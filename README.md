# Undervisited Radar

`main.ts` (Node 22, no dependencies) reads each `/input/<id>.in` snapshot and writes
`/output/<id>.out` as `{"ranked":[...]}`.

- **Features per eligible game**: robust recent level (median of the last 3 days, with one-day
  spikes clipped and fading spikes cut off), growth slopes over the last week and the whole
  history, a 30-day projection against the 100,000 target, favorites/visits, session length,
  launch flag (4 days old or less), age, acceleration, and interactions with platform drift.
- **Platform drift**: median change, first week to second, of established games
  (25,000+ visits, 30+ days old).
- **Model**: ridge regressions of log(next-30-day visits), one for viral weeks (drift > 0.1) and
  one for the rest, fitted on the 12 practice snapshots. Games are ranked by how many residual
  spreads the prediction stands above the visits they still need.
- **List length**: empty when drift < -0.10 (a week where nothing breaks out), 2 to 3 picks in quiet weeks,
  6 in normal weeks, 10 in viral weeks.
