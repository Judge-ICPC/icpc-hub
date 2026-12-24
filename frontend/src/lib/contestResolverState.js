/** Apply one presentation event to an immutable copy of the current standings. */
export function applyResolverStep(standings, event) {
  if (!event) return standings;
  const from = standings.findIndex((row) => row.key === event.participantKey);
  if (from < 0) return standings;
  const rows = standings.map((row) => ({ ...row, cells: { ...row.cells } }));
  const [row] = rows.splice(from, 1);
  row.solved = event.newSolved;
  row.penalty = event.newPenalty;
  row.cells[event.problemIndex] = { ...event.cell, frozenAttempts: 0 };
  const to = Math.min(rows.length, Math.max(0, event.newRank - 1));
  rows.splice(to, 0, row);
  return rows.map((item, index) => ({ ...item, rank: index + 1 }));
}

export function resolverStandings(payload, step) {
  const count = Math.min(payload.revealEvents.length, Math.max(0, Math.floor(step) || 0));
  return payload.revealEvents.slice(0, count).reduce(applyResolverStep, payload.initialStandings);
}

/** True when the most recent reveal event targets this exact row and problem code. */
export function isRevealedCell(last, rowKey, code) {
  if (!last || rowKey === undefined || rowKey === null || code === undefined || code === null) {
    return false;
  }
  return last.participantKey === rowKey && String(last.problemIndex) === String(code);
}
