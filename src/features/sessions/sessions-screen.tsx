"use client";

import {
  CalendarDays,
  ChevronDown,
  Clock3,
  FilePlus2,
  NotebookPen,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/shell/page-header";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useUser } from "@/features/auth/auth-provider";
import { useCategories } from "@/features/categories/categories-provider";
import { pathTo } from "@/features/categories/tree";
import type { Category } from "@/features/categories/types";
import { useSummaries } from "@/features/stats/summaries-provider";
import { formatDuration } from "@/lib/format";
import { requireFirebase } from "@/lib/firebase/client";
import { toDateKey } from "@/lib/dates";
import {
  correctSession,
  createManualSession,
  deleteSession,
  loadOlderSessions,
  SESSION_PAGE_SIZE,
  subscribeLatestSessions,
  updateSessionNotes,
  type SessionCursor,
} from "./repository";
import type { SessionStatus, StudySession } from "./types";

function mergeSessions(previous: StudySession[], incoming: StudySession[]) {
  const byId = new Map(previous.map((session) => [session.id, session]));
  for (const session of incoming) byId.set(session.id, session);
  return [...byId.values()].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
}

function localDateTimeValue(value: Date) {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function fromLocalDateTime(value: string) {
  const result = new Date(value);
  return Number.isFinite(result.getTime()) ? result : null;
}

function displayDate(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function categoryLabel(session: StudySession) {
  return session.categoryNames.join(" › ") || "Uncategorized";
}

function categoryOptions(categories: Category[]) {
  return categories
    .filter((category) => !category.deletedAt && category.isActive)
    .map((category) => ({
      id: category.id,
      label: [...category.ancestorIds, category.id]
        .map((id) => categories.find((entry) => entry.id === id)?.name)
        .filter((name): name is string => Boolean(name))
        .join(" › "),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function SessionsScreen() {
  const user = useUser();
  return <SessionsScreenContent key={user.uid} userUid={user.uid} />;
}

function SessionsScreenContent({ userUid }: { userUid: string }) {
  const { categories, byId } = useCategories();
  const { summaries } = useSummaries();
  const [records, setRecords] = useState<StudySession[]>([]);
  const [cursor, setCursor] = useState<SessionCursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [editor, setEditor] = useState<StudySession | "new" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudySession | null>(null);
  const [notesTarget, setNotesTarget] = useState<StudySession | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    return subscribeLatestSessions(
      requireFirebase().db,
      userUid,
      (page, nextCursor, more) => {
        setRecords((previous) => mergeSessions(previous, page));
        setCursor(nextCursor);
        setHasMore(more);
        setLoading(false);
      },
      (cause) => {
        setError(cause);
        setLoading(false);
      },
    );
  }, [userUid]);

  const options = useMemo(() => categoryOptions(categories), [categories]);
  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return records.filter((session) => {
      if (categoryFilter !== "all" && !session.categoryPath.includes(categoryFilter)) {
        return false;
      }
      if (statusFilter !== "all" && session.status !== statusFilter) return false;
      if (fromDate && session.dateKey < fromDate) return false;
      if (toDate && session.dateKey > toDate) return false;
      if (
        needle &&
        !`${categoryLabel(session)} ${session.notes} ${session.mode}`
          .toLocaleLowerCase()
          .includes(needle)
      ) {
        return false;
      }
      return true;
    });
  }, [records, categoryFilter, statusFilter, fromDate, toDate, search]);

  const groups = useMemo(() => {
    const byDay = new Map<string, StudySession[]>();
    for (const session of filtered) {
      const current = byDay.get(session.dateKey) ?? [];
      current.push(session);
      byDay.set(session.dateKey, current);
    }
    return [...byDay.entries()].sort(([a], [b]) => b.localeCompare(a));
  }, [filtered]);

  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await loadOlderSessions(requireFirebase().db, userUid, cursor);
      setRecords((previous) => mergeSessions(previous, page.sessions));
      setCursor(page.cursor);
      setHasMore(page.hasMore);
    } catch (cause) {
      toast.error("Couldn't load older sessions", {
        description: cause instanceof Error ? cause.message : undefined,
      });
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, loadingMore, userUid]);

  const saveEditor = async (value: SessionEditorValue) => {
    try {
      if (editor === "new") {
        await createManualSession(requireFirebase().db, userUid, value);
        toast.success("Session added");
      } else if (editor) {
        await correctSession(requireFirebase().db, userUid, editor, value);
        const categoryPath = value.categoryPath;
        const updated: StudySession = {
          ...editor,
          ...value,
          categoryId: categoryPath[0] ?? null,
          subcategoryId:
            categoryPath.length > 1 ? categoryPath[categoryPath.length - 1] : null,
          dateKey: toDateKey(value.startedAt),
          updatedAt: new Date(),
          correctedAt: new Date(),
        };
        setRecords((previous) =>
          mergeSessions(
            previous.filter((session) => session.id !== editor.id),
            [updated],
          ),
        );
        toast.success("Session corrected", {
          description: "Daily totals were updated using the session's recorded path.",
        });
      }
      setEditor(null);
    } catch (cause) {
      toast.error("Couldn't save this session", {
        description: cause instanceof Error ? cause.message : undefined,
      });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteSession(requireFirebase().db, userUid, deleteTarget.id);
      setRecords((previous) =>
        previous.filter((session) => session.id !== deleteTarget.id),
      );
      toast.success("Session deleted", {
        description: "Its contribution was removed from daily totals.",
      });
    } catch (cause) {
      toast.error("Couldn't delete this session", {
        description: cause instanceof Error ? cause.message : undefined,
      });
    } finally {
      setDeleteTarget(null);
    }
  };

  const saveNotes = async () => {
    if (!notesTarget) return;
    setSavingNotes(true);
    try {
      await updateSessionNotes(requireFirebase().db, userUid, notesTarget.id, notesDraft);
      setRecords((previous) =>
        previous.map((session) =>
          session.id === notesTarget.id
            ? { ...session, notes: notesDraft, updatedAt: new Date() }
            : session,
        ),
      );
      setNotesTarget(null);
      toast.success("Notes saved");
    } catch (cause) {
      toast.error("Couldn't save notes", {
        description: cause instanceof Error ? cause.message : undefined,
      });
    } finally {
      setSavingNotes(false);
    }
  };

  const visibleFocusMs = filtered.reduce((sum, session) => sum + session.focusedMs, 0);
  const visiblePomodoros = filtered.filter(
    (session) => session.mode === "pomodoro" && session.status === "completed",
  ).length;

  return (
    <>
      <PageHeader
        title="Session History"
        description="A record of focused work. Breaks and abandoned sessions never count as study time."
        actions={
          <>
            <Button onClick={() => setEditor("new")}>
              <FilePlus2 />
              Add session
            </Button>
          </>
        }
      />

      <section className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Metric label="Loaded focus time" value={formatDuration(visibleFocusMs)} />
        <Metric label="Completed Pomodoros" value={String(visiblePomodoros)} />
        <Metric
          label="Days with recorded focus"
          value={String(summaries.filter((summary) => summary.focusMs > 0).length)}
          className="col-span-2 md:col-span-1"
        />
      </section>

      <section
        aria-label="Filter sessions"
        className="glass mb-6 grid gap-3 rounded-2xl p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <label className="relative sm:col-span-2 xl:col-span-1">
            <span className="sr-only">Search sessions</span>
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-9"
              placeholder="Search category or notes"
            />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            Category
            <select
              className="h-8 rounded-lg border border-input bg-background px-2 text-sm text-foreground"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="all">All categories</option>
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            Status
            <select
              className="h-8 rounded-lg border border-input bg-background px-2 text-sm text-foreground"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All sessions</option>
              <option value="completed">Completed</option>
              <option value="partial">Partial</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            From
            <Input
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
            />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            To
            <Input
              type="date"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
            />
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          Showing {filtered.length} of {records.length} loaded records. Focus totals
          include partial sessions; Pomodoro counts include completed Pomodoro-mode
          sessions only.
        </p>
      </section>

      {error ? (
        <ErrorState
          title="Couldn't load session history"
          description={error.message}
          onRetry={() => window.location.reload()}
        />
      ) : loading ? (
        <div className="grid gap-3" aria-busy="true" aria-label="Loading session history">
          {[0, 1, 2].map((item) => (
            <div key={item} className="glass grid gap-3 rounded-2xl p-4">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          ))}
        </div>
      ) : groups.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title={
            records.length === 0 ? "Your study history starts here" : "No sessions match"
          }
          description={
            records.length === 0
              ? "Completed focus sessions and manual entries will appear here. Your timer is ready when you are."
              : "Try changing the filters or add a session you tracked elsewhere."
          }
          action={
            records.length === 0 ? (
              <Button variant="outline" onClick={() => setEditor("new")}>
                <FilePlus2 />
                Add a past session
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-6">
          {groups.map(([dateKey, daySessions]) => {
            const dayTotal = daySessions.reduce(
              (sum, session) => sum + session.focusedMs,
              0,
            );
            const dayPomodoros = daySessions.filter(
              (session) => session.mode === "pomodoro" && session.status === "completed",
            ).length;
            return (
              <section key={dateKey} aria-labelledby={`day-${dateKey}`}>
                <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="size-4 text-brand" aria-hidden="true" />
                    <h2 id={`day-${dateKey}`} className="text-sm font-semibold">
                      {displayDate(dateKey)}
                    </h2>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatDuration(dayTotal)} · {daySessions.length} loaded{" "}
                    {daySessions.length === 1 ? "session" : "sessions"}
                    {dayPomodoros > 0 ? ` · ${dayPomodoros} Pomodoros` : ""}
                  </p>
                </div>
                <ul className="grid gap-3">
                  {daySessions.map((session) => (
                    <SessionCard
                      key={session.id}
                      session={session}
                      onEdit={() => setEditor(session)}
                      onDelete={() => setDeleteTarget(session)}
                      onNotes={() => {
                        setNotesTarget(session);
                        setNotesDraft(session.notes);
                      }}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
          {hasMore && (
            <Button
              variant="outline"
              onClick={() => void loadMore()}
              disabled={loadingMore}
            >
              <ChevronDown />
              {loadingMore ? "Loading…" : `Load ${SESSION_PAGE_SIZE} older sessions`}
            </Button>
          )}
        </div>
      )}

      <SessionEditor
        key={editor === "new" ? "new" : (editor?.id ?? "closed")}
        session={editor}
        options={options}
        byId={byId}
        onClose={() => setEditor(null)}
        onSave={saveEditor}
      />
      <Dialog
        open={Boolean(notesTarget)}
        onOpenChange={(open) => !open && setNotesTarget(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Session notes</DialogTitle>
            <DialogDescription>
              Notes are saved with this session and do not change productivity totals.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={notesDraft}
            onChange={(event) => setNotesDraft(event.target.value)}
            maxLength={2000}
            rows={5}
            aria-label="Session notes"
            placeholder="What did you work on?"
          />
          <p className="text-right text-xs text-muted-foreground">
            {notesDraft.length}/2000
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNotesTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => void saveNotes()}
              disabled={savingNotes || notesDraft.length > 2000}
            >
              {savingNotes ? "Saving…" : "Save notes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this session?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the session and adjusts its daily and category
              totals. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteTarget(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void confirmDelete()}>
              Delete session
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Metric({
  label,
  value,
  className = "",
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={`glass rounded-2xl p-4 ${className}`}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}

function SessionCard({
  session,
  onEdit,
  onDelete,
  onNotes,
}: {
  session: StudySession;
  onEdit: () => void;
  onDelete: () => void;
  onNotes: () => void;
}) {
  return (
    <li className="glass group rounded-2xl p-4 transition-shadow hover:shadow-lg hover:shadow-brand/5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
          <Clock3 className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">{categoryLabel(session)}</h3>
            <Badge variant={session.status === "completed" ? "secondary" : "outline"}>
              {session.status === "completed" ? "Completed" : "Partial"}
            </Badge>
            <Badge variant="outline">
              {session.mode === "pomodoro"
                ? "Pomodoro"
                : session.mode === "custom"
                  ? "Custom"
                  : "Manual"}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {session.startedAt.toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
            })}
            {" – "}
            {session.endedAt.toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
            })}
            {" · "}
            {formatDuration(session.focusedMs)} focused
          </p>
          {session.notes && (
            <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
              {session.notes}
            </p>
          )}
        </div>
        <div className="flex shrink-0 gap-1 self-end sm:self-start">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Edit session notes"
            onClick={onNotes}
          >
            <NotebookPen />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Correct session"
            onClick={onEdit}
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Delete session"
            className="text-muted-foreground hover:text-destructive"
            onClick={onDelete}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
    </li>
  );
}

interface SessionEditorValue {
  startedAt: Date;
  endedAt: Date;
  focusedMs: number;
  status: SessionStatus;
  categoryPath: string[];
  categoryNames: string[];
  notes: string;
}

function SessionEditor({
  session,
  options,
  byId,
  onClose,
  onSave,
}: {
  session: StudySession | "new" | null;
  options: { id: string; label: string }[];
  byId: ReadonlyMap<string, Category>;
  onClose: () => void;
  onSave: (value: SessionEditorValue) => Promise<void>;
}) {
  const isNew = session === "new";
  const existing = session && session !== "new" ? session : null;
  const now = new Date();
  const defaultEnd = existing?.endedAt ?? now;
  const defaultStart =
    existing?.startedAt ?? new Date(defaultEnd.getTime() - 25 * 60_000);
  const initialLeaf = existing?.categoryPath.at(-1) ?? "";
  const [startedInput, setStartedInput] = useState(localDateTimeValue(defaultStart));
  const [endedInput, setEndedInput] = useState(localDateTimeValue(defaultEnd));
  const [minutes, setMinutes] = useState(
    String(Math.max(1, Math.round((existing?.focusedMs ?? 25 * 60_000) / 60_000))),
  );
  const [status, setStatus] = useState<SessionStatus>(existing?.status ?? "completed");
  const [categoryId, setCategoryId] = useState(initialLeaf);
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);

  const staleOption =
    existing && initialLeaf && !options.some((option) => option.id === initialLeaf)
      ? {
          id: initialLeaf,
          label: existing.categoryNames.join(" › ") || "Deleted category (historical)",
        }
      : null;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const startedAt = fromLocalDateTime(startedInput);
    const endedAt = fromLocalDateTime(endedInput);
    const focusedMinutes = Number(minutes);
    if (
      !startedAt ||
      !endedAt ||
      !Number.isFinite(focusedMinutes) ||
      focusedMinutes <= 0
    ) {
      toast.error("Enter valid session times and a positive focus duration.");
      return;
    }
    const path = categoryId ? pathTo(byId, categoryId) : [];
    if (categoryId && path.length === 0) {
      toast.error("The selected category is no longer available.");
      return;
    }
    setSubmitting(true);
    try {
      await onSave({
        startedAt,
        endedAt,
        focusedMs: Math.round(focusedMinutes * 60_000),
        status: isNew ? "completed" : status,
        categoryPath: path.map((category) => category.id),
        categoryNames: path.map((category) => category.name),
        notes,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={Boolean(session)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isNew ? "Add a past session" : "Correct session"}</DialogTitle>
          <DialogDescription>
            {isNew
              ? "Manually tracked focus is clearly marked and does not count as a Pomodoro."
              : "Corrections update the original totals while preserving this session's historical category path."}
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-xs font-medium">
              Started
              <Input
                type="datetime-local"
                required
                value={startedInput}
                onChange={(event) => setStartedInput(event.target.value)}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-medium">
              Ended
              <Input
                type="datetime-local"
                required
                value={endedInput}
                onChange={(event) => setEndedInput(event.target.value)}
              />
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-xs font-medium">
              Actual focused minutes
              <Input
                type="number"
                min="1"
                max="1440"
                step="1"
                required
                value={minutes}
                onChange={(event) => setMinutes(event.target.value)}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-medium">
              Category
              <select
                className="h-8 rounded-lg border border-input bg-background px-2 text-sm text-foreground"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
              >
                <option value="">Uncategorized</option>
                {staleOption && (
                  <option value={staleOption.id}>{staleOption.label}</option>
                )}
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!isNew && (
            <label className="grid gap-1.5 text-xs font-medium">
              Record status
              <select
                className="h-8 rounded-lg border border-input bg-background px-2 text-sm text-foreground"
                value={status}
                onChange={(event) => setStatus(event.target.value as SessionStatus)}
              >
                <option value="completed">Completed</option>
                <option value="partial">Partial</option>
              </select>
            </label>
          )}
          <label className="grid gap-1.5 text-xs font-medium">
            Notes
            <Textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="What did you study?"
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Focused minutes must fit within the selected time window. Breaks are never
            included in study totals.
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving…" : isNew ? "Add session" : "Save correction"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
