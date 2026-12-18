# Duration

A `Duration` is a length of time: seconds, as a `Float64`, below zero
for one that goes back. It is what lies between two
[`Date`](Date.md)s, and what is added to one.

```typescript
let main() {
  let talk = Duration(hours: 1, minutes: 30)
  say("0: ", talk)
  say("1: ", (talk.seconds, talk.minutes, talk.hours))
  let start = Date(year: 2026, month: 12, day: 11, hour: 9)
  say("2: ", start + talk)
  say("3: ", Date(year: 2027).since(start))
  say("4: ", talk * 2.0 - Duration(minutes: 45))
  say("5: ", Duration::parse("PT45M"))
}
```

```text
0: PT1H30M
1: (5400.0, 90.0, 1.5)
2: 2026-12-11T10:30:00Z
3: P20DT15H
4: PT2H15M
5: some(PT45M)
```

It is part of the [standard library](Toplevel.md), a struct of one
field:

```typescript
struct Duration { .seconds:Float64 }
```

- A day is 24 hours, 86400 seconds, as it is to a `Date`. Nothing is
  larger: a month and a year are of no one length.
- It is `Equatable`, `Comparable`, `Hashable` and `Textable`.

## Making one

| Written                               | Is                                  |
| ------------------------------------- | ----------------------------------- |
| `Duration(90.0)`, `Duration(seconds: 90.0)` | so many seconds               |
| `Duration(minutes: 1, seconds: 30.0)` | minutes, and seconds if given       |
| `Duration(hours: 1, minutes: 30)`     | hours, and minutes and seconds if given |
| `Duration(days: 2, hours: 12)`        | days, and the rest if given         |
| `Duration(string: text)`, `Duration::parse(text)` | the one that the text is, a `Duration?` |
| `a.since(b)`                          | the time from the `Date` `b` to `a` |

`Duration(days:)`, `Duration(hours:)` and `Duration(minutes:)` are
`Duration::fromDays`, `::fromHours` and `::fromMinutes`. The days, the
hours and the minutes are each an `Int64`, and the seconds a `Float64`.

```typescript
let main() {
  say("0: ", Duration(seconds: 0.25))
  say("1: ", Duration(minutes: 90))
  say("2: ", Duration(days: 1, hours: 2, minutes: 3, seconds: 4.5))
  say("3: ", Duration(hours: -1, minutes: 30))
  say("4: ", Duration(days: 7).seconds)
  // An hour and a half, by the seconds.
  say("5: ", Duration(seconds: 1.5 * 3600.0))
}
```

```text
0: PT0.25S
1: PT1H30M
2: P1DT2H3M4.5S
3: -PT30M
4: 604800.0
5: PT1H30M
```

- The parts are added up, whatever their signs and sizes: 90 minutes is
  an hour and a half, and an hour back with 30 minutes on is half an
  hour back.
- Part of an hour or of a day is given in seconds, or by `*` and `/`.

## How long

| Written       | Is                                            |
| ------------- | --------------------------------------------- |
| `d.seconds`   | all of it in seconds, the field itself        |
| `d.minutes`   | all of it in minutes                          |
| `d.hours`     | all of it in hours                            |
| `d.days`      | all of it in days                             |

Each is a `Float64`, and all of the duration, not what is left over of
a larger unit: `Duration(minutes: 90).minutes` is 90, and its `.hours`
is 1.5. The names are Perl's, of `Time::Seconds`.

```typescript
let main() {
  let flight = Duration(hours: 13, minutes: 45)
  say((flight.seconds, flight.minutes, flight.hours, flight.days))
}
```

```text
(49500.0, 825.0, 13.75, 0.5729166666666666)
```

## Its parts

`d.parts` is what it is made of: its whole days, and the hours, the
minutes, the seconds and the nanoseconds left over, in a struct of
their own.

```typescript
struct DurationParts {
  .days:Int64 = 0,
  .hours:Int64 = 0,
  .minutes:Int64 = 0,
  .seconds:Int64 = 0,
  .nanoseconds:Int64 = 0,
}
```

| Written                | Is                                          |
| ---------------------- | ------------------------------------------- |
| `d.parts`              | the parts of `d`, a `DurationParts`         |
| `d.parts.hours`        | the hours left over of its days, from 0 to 23 |
| `Duration(parts: p)`   | the duration that the parts are together    |

```typescript
let main() {
  let flight = Duration(hours: 37, minutes: 45, seconds: 30.5)
  let p = flight.parts
  say("0: ", (p.days, p.hours, p.minutes, p.seconds, p.nanoseconds))
  say("1: ", (flight.hours, p.hours))
  // One that goes back: every part is below zero.
  let back = (-flight).parts
  say("2: ", (back.days, back.hours, back.minutes, back.seconds))
  say("3: ", Duration(parts: p) == flight)
  say("4: ", Duration(parts: DurationParts(hours: 1, minutes: 30)))
}
```

```text
0: (1, 13, 45, 30, 500000000)
1: (37.758472222222224, 13)
2: (-1, -13, -45, -30)
3: true
4: PT1H30M
```

- The parts are of the length, whichever way it goes, and each has the
  sign of the duration, as in JavaScript's `Temporal`: together they are
  always the duration, with no sign apart to remember.
- `.parts.hours` is what is left over, and `.hours` is all of it:
  of a day and a half they are 12 and 36.
- `.nanoseconds` is as near as a `Float64` of seconds keeps it.
- The parts of a duration whose seconds are `nan`, infinite or past
  what an `Int64` holds are all 0.
- A `DurationParts` may be made by hand, each part 0 if it is not
  given, and of any size and sign: `Duration(parts:)` adds them up.

## Sums

| Written            | Is                                                |
| ------------------ | ------------------------------------------------- |
| `a + b`, `a - b`   | the two together, and `a` without `b`             |
| `-d`               | as long, the other way                            |
| `d * x`, `d / x`   | `x` times as long, and one of `x` parts; `x` a `Float64` |
| `d.abs()`          | as long, forwards                                 |
| `a < b`, `a == b`  | whether `a` is the shorter; as long               |
| `date + d`, `date - d` | the [`Date`](Date.md) so much later, and earlier |

```typescript
let main() {
  let lap = Duration(minutes: 1, seconds: 23.5)
  let race = lap * 58.0
  say("0: ", (race, race.hours))
  say("1: ", (race - lap, -lap, (lap - race).abs()))
  say("2: ", (lap < race, race.seconds / lap.seconds))
  var laps = [Duration(83.5), Duration(81.25), Duration(84.0)]
  laps.sort(by: { $0 < $1 })
  say("3: ", laps)
  var total = Duration(0.0)
  for one in laps { total = total + one }
  say("4: ", (total, total / 3.0))
}
```

```text
0: (PT1H20M43S, 1.3452777777777778)
1: (PT1H19M19.5S, -PT1M23.5S, PT1H19M19.5S)
2: (true, 58.0)
3: [PT1M21.25S, PT1M23.5S, PT1M24S]
4: (PT4M8.75S, PT1M22.916666667S)
```

- How many times one goes into another is of their seconds:
  `a.seconds / b.seconds`. `/` takes a `Float64`, and a type has one
  function for an operator.
- One that goes back is the shorter of any that goes forward: `<` is of
  the seconds, signs and all.

## Text

`d.toText()`, which is what `say` writes, is the duration as
[ISO 8601](https://www.rfc-editor.org/rfc/rfc3339#appendix-A) has it:
`P`, the days and `D` if there are any, and after `T` the hours with
`H`, the minutes with `M` and the seconds with `S`.

```typescript
let main() {
  for seconds in [0.0, 0.5, 90.0, 3600.0, 86400.0, 93784.25, -300.0] {
    say("0: ", Duration(seconds))
  }
  say("1: ", Duration(F64::infinity))
  for text in [
    "PT1H30M", "P2W", "P1DT12H", "PT90M", "pt0,5s", "-PT5M", "P1M", "1h30m",
  ] {
    say("2: ", (text, Duration::parse(text)))
  }
}
```

```text
0: PT0S
0: PT0.5S
0: PT1M30S
0: PT1H
0: P1D
0: P1DT2H3M4.25S
0: -PT5M
1: inf
2: ("PT1H30M", some(PT1H30M))
2: ("P2W", some(P14D))
2: ("P1DT12H", some(P1DT12H))
2: ("PT90M", some(PT1H30M))
2: ("pt0,5s", some(PT0.5S))
2: ("-PT5M", some(-PT5M))
2: ("P1M", nil)
2: ("1h30m", nil)
```

Written:

- Only the parts that are not zero are written, and `PT0S` for none at
  all. A duration that goes back has `-` before the `P`.
- What is past the second comes after a point, in the fewest digits
  that read back as the same duration, and in nine at most.
- One whose seconds are `nan`, infinite or past what an `Int64` holds
  is written as its seconds are.

Read, by `Duration::parse(text)` and `Duration(string: text)`, which
take a `Text` or `Bytes` and give a `Duration?`:

- weeks, `W`, and days, `D`, before the `T`; hours, minutes and seconds
  after it, in that order, each once at most and at least one of them
  all. The letters may be small.
- Any number of each: `PT90M` is an hour and a half, and is written
  back `PT1H30M`.
- A point, or a comma, in the seconds only, of which nine digits are
  kept.
- `-` or `+` before the `P`, for all of it.
- Years and months are not read, `P1Y`, `P1M`: they are of no one
  length. Nor is a time written as a date is, `P0000-00-01T12:00:00`.

## Waiting

[`sleep`](Promise.md) takes a `Duration`, as it takes seconds, and is
resolved that much later. One of none, or one that goes back, is no
wait at all.

```typescript
async let main() {
  let from = Date::now()
  await sleep(Duration(seconds: 0.05))
  await sleep(0.05)
  let took = Date::now().since(from)
  say((took > Duration(0.09), took < Duration(minutes: 1)))
}
```

```text
(true, true)
```

What `sleep` takes is of the trait `Elapsing`, which a `Duration` and a
`Float64` of seconds each are, so a function of one's own takes either
the same way: `let wait<T:Elapsing>(time:T) { sleep(time) }`.

## What it does not have

- No weeks, months or years among its parts: the days are the largest.
- No months and no years. The same day a month later is by the
  calendar: [`Date(year:month:day:)`](Date.md#making-one) carries.
- No kind of its own in a [`SION`](SION.md): its seconds are a float
  there, or its text a string.
