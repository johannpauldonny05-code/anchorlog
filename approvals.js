// Requests to change saved hours. A supervisor asks and gives a reason; the entry only changes after an admin says yes.
// Nothing here touches the screen or the storage: app.js draws the screens and keeps the list.
// A request: { id, kind, logId, by, at, why, seenAt, before, next, status, answer }
//   kind: 'change', 'remove' or 'restore' (put a removed entry back)
//   seenAt: when the entry was last touched as the supervisor saw it, so an answer never lands on a newer version
//   next: the new values, for a change only
//   status: 'waiting', 'yes', 'no' or 'cancelled'; answer: { by, byName, at, why }
const Approvals = (() => {
  // The entry as it was, added to its own history.
  const pastOf = (l) => { const { was, ...before } = l; return [...(was || []), before].slice(-20); };
  const make = (kind, log, { id, by, at, why, next }) => {
    const { was, ...before } = log;
    return { id, kind, logId: log.id, by, at, why, seenAt: lastTouched(log), before, ...(kind === 'change' ? { next } : {}), status: 'waiting' };
  };
  // The entry after a yes. ok tells the office who approved it and why it was asked.
  function apply(log, r, answer) {
    const { void: gone, ...kept } = log, mark = { changed: answer.at, was: pastOf(log), ok: { by: answer.by, byName: answer.byName, at: answer.at, why: r.why } };
    if (r.kind === 'change') return { ...r.next, id: log.id, by: log.by, at: log.at, ...mark };
    if (r.kind === 'remove') return { ...log, ...mark, void: { at: answer.at, why: r.why } };
    return { ...kept, ...mark };
  }
  // What the entry's hours would be, to look for someone logged twice. Nothing to check when it is removed.
  const wanted = (r) => r.kind === 'remove' ? null : r.kind === 'change' ? r.next : r.before;
  const isStale = (r, log) => !log || lastTouched(log) !== r.seenAt;
  const waitingFor = (list, logId) => list.find((r) => r.logId === logId && r.status === 'waiting');
  const latestFor = (list, logId) => list.filter((r) => r.logId === logId).pop();
  return { make, apply, wanted, isStale, waitingFor, latestFor };
})();
