"use client";

import { addDays, format } from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight, NotebookPen } from "lucide-react";
import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useUser } from "@/features/auth/auth-provider";
import {
  saveJournalEntry,
  subscribeJournalEntries,
  subscribeJournalEntry,
  RECENT_JOURNAL_ENTRIES,
  isValidJournalDateKey,
  type JournalEntry,
  type JournalFields,
} from "@/features/journal/journal-repository";
import { fromDateKey, toDateKey, type DateKey } from "@/lib/dates";
import { requireFirebase } from "@/lib/firebase/client";

const EMPTY_FIELDS: JournalFields = {
  learned: "",
  accomplished: "",
  tomorrow: "",
};

function subscribeToLocalDate(onChange: () => void) {
  let timeout = 0;
  const schedule = () => {
    const now = new Date();
    const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    timeout = window.setTimeout(
      () => {
        onChange();
        schedule();
      },
      Math.max(1000, nextDay.getTime() - now.getTime() + 50),
    );
  };
  schedule();
  return () => window.clearTimeout(timeout);
}

function currentLocalDateKey(): DateKey {
  return toDateKey(new Date());
}

function serverLocalDateKey(): DateKey | "" {
  return "";
}

function fieldsFrom(entry: JournalEntry | undefined): JournalFields {
  if (!entry) return EMPTY_FIELDS;
  return {
    learned: entry.learned,
    accomplished: entry.accomplished,
    tomorrow: entry.tomorrow,
  };
}

function hasContent(fields: JournalFields) {
  return Boolean(
    fields.learned.trim() || fields.accomplished.trim() || fields.tomorrow.trim(),
  );
}

export function JournalScreen() {
  const user = useUser();
  return <JournalWorkspace key={user.uid} uid={user.uid} />;
}

function JournalWorkspace({ uid }: { uid: string }) {
  const todayKey = useSyncExternalStore(
    subscribeToLocalDate,
    currentLocalDateKey,
    serverLocalDateKey,
  );
  const [selectedDateOverride, setSelectedDateOverride] = useState<DateKey | null>(null);
  const selectedDate = selectedDateOverride ?? todayKey;
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [drafts, setDrafts] = useState<Record<string, JournalFields>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    return subscribeJournalEntries(
      requireFirebase().db,
      uid,
      (nextEntries) => {
        setEntries(nextEntries);
        setLoading(false);
        setLoadError(null);
      },
      (error) => {
        setLoading(false);
        setLoadError(error);
      },
    );
  }, [uid]);

  const selectedEntry = useMemo(
    () => entries.find((entry) => entry.dateKey === selectedDate),
    [entries, selectedDate],
  );
  // The live list holds only the newest entries. A selected day older than
  // that window is read on its own, and editing waits for it so saving can't
  // blank the fields of an entry that simply wasn't loaded.
  const oldestLoaded = entries.at(-1)?.dateKey;
  const lookupDate =
    !loading &&
    entries.length >= RECENT_JOURNAL_ENTRIES &&
    selectedDate &&
    oldestLoaded &&
    selectedDate < oldestLoaded
      ? selectedDate
      : null;
  const [lookup, setLookup] = useState<{
    dateKey: DateKey;
    entry: JournalEntry | null;
  } | null>(null);
  useEffect(() => {
    if (!lookupDate) return;
    return subscribeJournalEntry(
      requireFirebase().db,
      uid,
      lookupDate,
      (entry) => setLookup({ dateKey: lookupDate, entry }),
      (error) => setLoadError(error),
    );
  }, [uid, lookupDate]);
  const lookupPending = lookupDate !== null && lookup?.dateKey !== lookupDate;
  const shownEntry = lookupDate
    ? lookupPending
      ? undefined
      : (lookup?.entry ?? undefined)
    : selectedEntry;
  const entryLoading = loading || lookupPending;
  const fields = drafts[selectedDate] ?? fieldsFrom(shownEntry);
  const savedFields = fieldsFrom(shownEntry);
  const dirty =
    fields.learned !== savedFields.learned ||
    fields.accomplished !== savedFields.accomplished ||
    fields.tomorrow !== savedFields.tomorrow;
  const recentEntries = entries.filter(hasContent);

  function updateField(key: keyof JournalFields, value: string) {
    if (!selectedDate) return;
    setDrafts((current) => ({
      ...current,
      [selectedDate]: { ...fields, [key]: value },
    }));
    setSaveError("");
  }

  function selectDate(value: string) {
    if (!todayKey || !isValidJournalDateKey(value) || value > todayKey) return;
    setSelectedDateOverride(value);
    setSaveError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedDate || !dirty || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      await saveJournalEntry(requireFirebase().db, uid, selectedDate, fields);
      setDrafts((current) => {
        const next = { ...current };
        delete next[selectedDate];
        return next;
      });
      toast.success("Journal entry saved");
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "The entry could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  }

  const selectedDateValue = selectedDate
    ? format(fromDateKey(selectedDate), "EEEE, MMMM d, yyyy")
    : "Loading today…";

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="A private daily reflection"
        title="Daily journal"
        description="Capture what you learned, what you finished, and what you want to focus on next."
      />

      {loadError && (
        <Card>
          <CardContent>
            <p className="text-sm text-destructive" role="alert">
              Your journal could not be loaded. {loadError.message}
            </p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="glass">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="grid size-10 place-items-center rounded-xl border border-border-strong bg-surface-2">
                <NotebookPen className="size-5 text-brand" aria-hidden="true" />
              </div>
              <div>
                <CardTitle>{selectedDateValue}</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  {entryLoading
                    ? "Loading…"
                    : shownEntry
                      ? "Saved reflection"
                      : "No entry saved for this day yet"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {selectedDateOverride && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedDateOverride(null)}
                >
                  Today
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Previous day"
                disabled={!selectedDate}
                onClick={() => {
                  if (selectedDate)
                    selectDate(toDateKey(addDays(fromDateKey(selectedDate), -1)));
                }}
              >
                <ChevronLeft />
              </Button>
              <Label className="sr-only" htmlFor="journal-date">
                Journal date
              </Label>
              <Input
                id="journal-date"
                type="date"
                value={selectedDate}
                max={todayKey ?? undefined}
                onChange={(event) => selectDate(event.target.value)}
                disabled={!todayKey}
                className="w-40"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Next day"
                disabled={!selectedDate || !todayKey || selectedDate >= todayKey}
                onClick={() => {
                  if (selectedDate)
                    selectDate(toDateKey(addDays(fromDateKey(selectedDate), 1)));
                }}
              >
                <ChevronRight />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={(event) => void save(event)} className="space-y-5">
              {(
                [
                  {
                    key: "learned",
                    label: "What did you learn?",
                    placeholder:
                      "A concept that clicked, a question to revisit, or a useful discovery…",
                  },
                  {
                    key: "accomplished",
                    label: "What did you accomplish?",
                    placeholder: "The work you completed or progress you made today…",
                  },
                  {
                    key: "tomorrow",
                    label: "What will you focus on next?",
                    placeholder: "One clear intention for your next study session…",
                  },
                ] as const
              ).map(({ key, label, placeholder }) => (
                <div key={key} className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor={`journal-${key}`}>{label}</Label>
                    <span className="text-xs text-muted-foreground">
                      {fields[key].length}/4000
                    </span>
                  </div>
                  <Textarea
                    id={`journal-${key}`}
                    value={fields[key]}
                    placeholder={placeholder}
                    maxLength={4000}
                    rows={5}
                    onChange={(event) => updateField(key, event.target.value)}
                    disabled={
                      !selectedDate || entryLoading || Boolean(loadError) || saving
                    }
                    className="min-h-32 resize-y"
                  />
                </div>
              ))}
              {saveError && (
                <p className="text-sm text-destructive" role="alert">
                  {saveError}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
                <p className="text-xs text-muted-foreground">
                  Entries are private to your signed-in account.
                </p>
                <Button
                  type="submit"
                  disabled={!dirty || saving || entryLoading || Boolean(loadError)}
                >
                  {saving ? "Saving…" : "Save entry"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="glass">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="size-4 text-brand" aria-hidden="true" />
              Recent entries
            </CardTitle>
            <p className="text-sm text-muted-foreground">Your latest saved reflections</p>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground" aria-live="polite">
                Loading journal…
              </p>
            ) : recentEntries.length ? (
              <ul className="space-y-2">
                {recentEntries.map((entry) => {
                  const preview = entry.accomplished || entry.learned || entry.tomorrow;
                  return (
                    <li key={entry.dateKey}>
                      <button
                        type="button"
                        aria-current={entry.dateKey === selectedDate ? "date" : undefined}
                        onClick={() => selectDate(entry.dateKey)}
                        className="w-full rounded-xl border border-border/70 bg-surface-1/50 p-3 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-current:border-brand/50 aria-current:bg-brand/5"
                      >
                        <span className="block text-sm font-medium">
                          {format(fromDateKey(entry.dateKey), "EEE, MMM d")}
                        </span>
                        <span className="mt-1 block line-clamp-2 text-xs text-muted-foreground">
                          {preview}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                Your saved entries will appear here. Start with one thing you learned
                today.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
