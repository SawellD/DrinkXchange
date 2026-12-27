// An evaluation needs a complete offer window, including at the closing boundary.
function fits(at, close, duration) {
  return !close || at + duration * 60000 <= close;
}
function cycles(start, close, interval, duration) {
  const step = interval * 60000;
  const count = Math.max(
    0,
    Math.floor((close - start - duration * 60000) / step),
  );
  return { count, first: start + step, last: start + step * count };
}
module.exports = { fits, cycles };
