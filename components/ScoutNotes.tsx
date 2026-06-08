"use client";

import { useEffect, useRef, useState } from "react";

// Per-player scouting notes. A GM can jot their own observations on any player
// in a team's scouting report; the note is saved to the browser's localStorage
// keyed by team + player, so it persists across visits on the same device.
//
// Intentionally backend-free: the rest of the app has no database, so notes
// live client-side. (A future version could sync these to an account.)
export function ScoutNotes({ noteKey }: { noteKey: string }) {
  const storageKey = `scout-note:${noteKey}`;
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null);

  // hydrate from storage once on mount
  useEffect(() => {
    try {
      setNote(localStorage.getItem(storageKey) ?? "");
    } catch {
      /* storage blocked (private mode); feature stays in-memory */
    }
    setLoaded(true);
  }, [storageKey]);

  // persist whenever the note changes (after the initial load)
  useEffect(() => {
    if (!loaded) return;
    try {
      if (note.trim()) localStorage.setItem(storageKey, note);
      else localStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
  }, [note, loaded, storageKey]);

  // focus the textarea when entering edit mode
  useEffect(() => {
    if (editing) taRef.current?.focus();
  }, [editing]);

  const hasNote = note.trim().length > 0;

  return (
    <div className="mt-3 pt-3 border-t border-gray-800/70">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-[0.15em] text-gray-500">My notes</span>
        {hasNote && !editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="text-[10px] text-gray-500 hover:text-gray-300"
          >
            edit
          </button>
        )}
      </div>

      {editing ? (
        <textarea
          ref={taRef}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => setEditing(false)}
          rows={3}
          placeholder="Your scouting observations…"
          className="w-full resize-y rounded border border-gray-700 bg-gray-950/70 px-2 py-1.5 text-[11px] leading-relaxed text-gray-200 placeholder:text-gray-600 focus:border-gray-500 focus:outline-none"
        />
      ) : hasNote ? (
        <p
          onClick={() => setEditing(true)}
          className="cursor-text whitespace-pre-wrap text-[11px] leading-relaxed text-gray-300"
        >
          {note}
        </p>
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="text-[11px] text-gray-600 hover:text-gray-400"
        >
          + add a note
        </button>
      )}
    </div>
  );
}
