/*
  Balance and tempo from a list of touches (used by the Camera lab only, for now).

  touches: [{ t, side }] in time order (t in ms, side 'left' or 'right').
  startT, endT: when counting started and stopped (ms).

  Everything here is plain information for the parent, never a score:
  - balance: how the touches split between his feet
  - pace: touches a second over the whole count
  - rhythm: how even the gaps between touches were
  - trend: whether he sped up or slowed down in the second half
*/

const RHYTHM_MIN_TOUCHES = 6;   // fewer than this is too few to judge

function touchStats(touches, startT, endT) {
  const left = touches.filter((x) => x.side === 'left').length;
  const right = touches.length - left;
  const total = touches.length;
  const seconds = Math.max(0, (endT - startT) / 1000);
  const stats = { left, right, total, seconds, leftShare: null, perSecond: null, gap: null, spread: null, rhythm: null, trend: null };
  if (total > 0) stats.leftShare = left / total;
  if (seconds >= 2) stats.perSecond = total / seconds;

  if (total >= RHYTHM_MIN_TOUCHES) {
    const gaps = [];
    for (let i = 1; i < total; i++) gaps.push((touches[i].t - touches[i - 1].t) / 1000);
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const sd = Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length);
    stats.gap = mean;
    stats.spread = sd;
    const variation = sd / mean;
    stats.rhythm = variation < 0.2 ? 'very even' : variation < 0.35 ? 'fairly even' : 'uneven';

    // Pace in the first half of the touches versus the second half.
    const half = Math.floor(total / 2);
    const rate = (list) => (list.length - 1) / ((list[list.length - 1].t - list[0].t) / 1000);
    const first = touches.slice(0, half), second = touches.slice(half);
    if (first.length >= 3 && second.length >= 3) {
      const change = rate(second) / rate(first) - 1;
      stats.trend = Math.abs(change) < 0.15 ? 'same' : change > 0 ? 'faster' : 'slower';
      stats.trendChange = change;
    }
  }
  return stats;
}

// The same numbers as short lines of text for the lab screen.
function touchStatsLines(s) {
  const pct = (x) => Math.round(x * 100) + '%';
  return {
    balance: s.total ? 'Left ' + s.left + ' · Right ' + s.right + ' (' + pct(s.leftShare) + ' left)' : '–',
    pace: s.perSecond === null ? '–' : s.perSecond.toFixed(1) + ' touches a second',
    rhythm: s.rhythm === null ? 'Needs ' + RHYTHM_MIN_TOUCHES + '+ touches'
      : s.rhythm[0].toUpperCase() + s.rhythm.slice(1) + ': ' + s.gap.toFixed(2) + ' s between touches (±' + s.spread.toFixed(2) + ')',
    trend: s.trend === null ? '–'
      : s.trend === 'same' ? 'Same pace all the way'
      : (s.trend === 'faster' ? 'Faster' : 'Slower') + ' in the second half (' + (s.trendChange > 0 ? '+' : '') + pct(s.trendChange) + ')'
  };
}
