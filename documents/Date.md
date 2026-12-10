# Date

A `Date` is a moment: the seconds since the start of 1970, in UTC, as a
`Float64`. It is made from those seconds, from the calendar, from text
or from the clock, and it gives the calendar and the text back.

```tsugi
let main() {
  let day = Date(year: 2026, month: 12, day: 11, hour: 9, minute: 30)
  say(day)
  say(day.epoch)
  say((day.year, day.month, day.day, day.weekday))
  let later = day + Duration(days: 21)
  say(later)
  say(later.since(day).hours)
  say(Date::parse("2026-12-11T09:30:00+09:00"))
  say(Date::now() > Date(year: 2026))
}
```

```text
2026-12-11T09:30:00Z
1796981400
(2026, 12, 11, 5)
2027-01-01T09:30:00Z
504
some(2026-12-11T00:30:00Z)
true
```

It is part of the [standard library](Toplevel.md), a struct of one
field:

```tsugi
struct Date { .epoch:Float64 }
```

- `.epoch` is the seconds since 1970-01-01T00:00:00Z, below zero before
  it, with what is past the second after the point. That is what a date
  is in a [`SION`](SION.md), and what Swift's and JavaScript's come to;
  the name is Perl's.
- The calendar is the Gregorian one, in UTC, at every year, those
  before it was made too. A day is 86400 seconds: there are no leap
  seconds, as on POSIX's clock.
- A `Float64` of seconds holds every whole second for 285 million years
  either way, and what is past the second to a quarter of a microsecond
  for the dates of this century.

## Making one

| Written                            | Is                                        |
| ---------------------------------- | ----------------------------------------- |
| `Date(0.0)`, `Date(epoch: 0.0)`    | so many seconds since the start of 1970   |
| `Date(year: 2026, month: 12, day: 11)` | that day of the calendar, at midnight, in UTC |
| `Date(string: text)`, `Date::parse(text)` | the date that the text is, a `Date?` |
| `Date::now()`                      | the moment it is, by the clock of the machine |

`Date(year:)` is `Date::fromYear`, and takes the rest by name, in this
order, each with what it is if it is not given:

| Name          | If not given | Is                                    |
| ------------- | ------------ | ------------------------------------- |
| `year:`       |              | the year; 0 is the year before 1      |
| `month:`      | 1            | from 1, which is January, to 12       |
| `day:`        | 1            | the day of the month, from 1          |
| `hour:`       | 0            | from 0 to 23                          |
| `minute:`     | 0            | from 0 to 59                          |
| `second:`     | 0            | from 0 to 59                          |
| `nanosecond:` | 0            | from 0 to 999999999                   |

```tsugi
let main() {
  say(Date(epoch: 1363896240.5))
  say(Date(year: 2026))
  say(Date(year: 2026, month: 12, day: 11, hour: 23, minute: 59, second: 59))
  // What is past its range is carried.
  say(Date(year: 2026, month: 13))
  say(Date(year: 2026, month: 3, day: 0))
  say(Date(year: 2026, month: 1, day: 1 + 100))
  say(Date(year: 2026, month: 1, day: 1, hour: -1))
}
```

```text
2013-03-21T20:04:00.5Z
2026-01-01T00:00:00Z
2026-12-11T23:59:59Z
2027-01-01T00:00:00Z
2026-02-28T00:00:00Z
2026-04-11T00:00:00Z
2025-12-31T23:00:00Z
```

- What is past its range is carried, as JavaScript does: month 13 is the
  January after, day 0 is the last day of the month before, and an hour
  below zero is in the day before. So the hundredth day after a day is
  `day: d + 100`, and the same day a month later is `month: m + 1`.
- `Date::now()` reads the clock that tells the time of day, which the
  machine may set back: to time a piece of work, the `since` of two of
  them is only as good as that. It is the one thing here that is not
  the same from one run to the next.
- A year beyond 300 billion either way is a date that is no number,
  `Date(F64::nan)`.

## The calendar

| Written          | Is                                                    |
| ---------------- | ----------------------------------------------------- |
| `date.year`      | the year                                              |
| `date.month`     | the month, from 1 to 12                               |
| `date.day`       | the day of the month, from 1                          |
| `date.hour`      | from 0 to 23                                          |
| `date.minute`    | from 0 to 59                                          |
| `date.second`    | from 0 to 59                                          |
| `date.nanosecond` | what is past the second, from 0 to 999999999         |
| `date.weekday`   | the day of the week, from 0, which is Sunday, to 6    |
| `date.epoch`     | the seconds since the start of 1970, the field itself |

All but the last are an `Int64`, and all are in UTC.

```tsugi
let main() {
  let names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
  for text in ["1970-01-01", "2000-02-29", "2026-12-11", "1969-07-20"] {
    if let date = Date::parse(text) {
      say((text, names[date.weekday], date.epoch))
    }
  }
  let moment = Date(epoch: -0.25)
  say((moment, moment.year, moment.second, moment.nanosecond))
  // The last day of February, any year.
  say(Date(year: 2100, month: 3, day: 0).day)
  say(Date(year: 2400, month: 3, day: 0).day)
}
```

```text
(1970-01-01, Thu, 0)
(2000-02-29, Tue, 951782400)
(2026-12-11, Fri, 1796947200)
(1969-07-20, Sun, -14256000)
(1969-12-31T23:59:59.75Z, 1969, 59, 750000000)
28
29
```

- `.nanosecond` is as near as a `Float64` of seconds keeps it: of
  `Date(1700000000.1)` it is 99999905, not 100000000.
- A date that the calendar does not reach, one whose seconds are `nan`
  or infinite or past what an `Int64` holds, has 0 for every part.

## Text

`date.text()`, which is what `say` writes, is the date in
[ISO 8601](https://www.rfc-editor.org/rfc/rfc3339), in UTC:
`2026-12-11T09:30:00Z`. `date.toISOString()` is the same under
JavaScript's name.

```tsugi
let main() {
  say(Date(0.0))
  say(Date(1363896240.5))
  say(Date(1700000000.123))
  say(Date(year: 10000))
  say(Date(year: -43, month: 3, day: 15))
  say(Date(F64::nan))
  for text in [
    "2026-12-11", "2026-12-11T09:30", "2026-12-11 09:30:15.25",
    "2026-12-11T09:30:15-08:00", "2026-12-11T09:30:15+0530",
    "+012026-12-11", "2026-02-30", "11 Dec 2026",
  ] {
    say((text, Date::parse(text)))
  }
}
```

```text
1970-01-01T00:00:00Z
2013-03-21T20:04:00.5Z
2023-11-14T22:13:20.123Z
+010000-01-01T00:00:00Z
-000043-03-15T00:00:00Z
nan
(2026-12-11, some(2026-12-11T00:00:00Z))
(2026-12-11T09:30, some(2026-12-11T09:30:00Z))
(2026-12-11 09:30:15.25, some(2026-12-11T09:30:15.25Z))
(2026-12-11T09:30:15-08:00, some(2026-12-11T17:30:15Z))
(2026-12-11T09:30:15+0530, some(2026-12-11T04:00:15Z))
(+012026-12-11, some(+012026-12-11T00:00:00Z))
(2026-02-30, nil)
(11 Dec 2026, nil)
```

Written:

- What is past the second comes after a point, in the fewest digits
  that read back as the same date, and in nine at most: `.5`, `.123`.
  There is no point if there is nothing past the second.
- A year before 0 or after 9999 has a sign and six digits or more:
  `+010000`, `-000043`. Year 0 is the year before year 1, and `-000043`
  the forty-fourth year before it.
- A date that the calendar does not reach is written as its seconds
  are: `nan`, `inf`.

Read, by `Date::parse(text)` and `Date(string: text)`, which take a
`String` or `Bytes` and give a `Date?`:

| Part     | Written                        | Notes                              |
| -------- | ------------------------------ | ---------------------------------- |
| the day  | `2026-12-11`                   | alone, it is midnight in UTC       |
| the time | `T09:30`, `T09:30:15`          | after `T`, `t` or a space          |
| the fraction | `.25`, `,25`               | after the seconds; nine digits are kept |
| the zone | `Z`, `+09:00`, `-0800`, `+05`  | no zone is UTC                     |
| the year | `2026`, `+012026`, `-000043`   | four digits, or a sign and four to eleven |

- All of the text must be the date: a space before or after it, a month
  13, a 30th of February, and an hour 24 are each `nil`.
- A time with no zone is in UTC, since there is no other zone to mean.
  A zone moves the moment: `09:30+09:00` is `00:30Z`.
- Second 60, which a leap second is written as, is read as the second
  after.
- ISO 8601's other forms are not read: `20261211`, a week `2026-W50-5`,
  a day of the year `2026-345`.

## Later, earlier and between

| Written              | Is                                               |
| -------------------- | ------------------------------------------------ |
| `date + duration`    | the date so much later, by a [`Duration`](Duration.md) |
| `date - duration`    | the date so much earlier                         |
| `a.since(b)`         | the `Duration` from `b` to `a`, below zero if `a` is the earlier |
| `a < b`, `a == b`    | whether `a` is the earlier; the same moment      |
| `date.hashValue`     | what makes it the key of a map                   |

A `Date` is `Equatable`, `Comparable`, `Hashable` and `Printable`.

```tsugi
let main() {
  let launch = Date(year: 2026, month: 12, day: 11, hour: 9)
  let landing = launch + Duration(hours: 30)
  say((landing, landing.since(launch), launch.since(landing)))
  say(landing.since(launch).seconds)
  say((launch < landing, launch == Date(launch.epoch)))
  var days = [landing, Date(0.0), launch]
  days.sort(by: { $0 < $1 })
  say(days)
  var log:[Date:String] = [:]
  log[launch] = "up"
  log[landing] = "down"
  say(log[launch + Duration(seconds: 108000.0)])
}
```

```text
(2026-12-12T15:00:00Z, P1DT6H, -P1DT6H)
108000
(true, true)
[1970-01-01T00:00:00Z, 2026-12-11T09:00:00Z, 2026-12-12T15:00:00Z]
some(down)
```

- `a - b` of two dates is not written: `-` takes a `Duration`, and
  `a.since(b)` is the one between.
- Seconds as a plain `Float64` are not added: `date + Duration(90.0)`.
- A month or a year later is by the calendar, not by seconds:
  `Date(year: d.year, month: d.month + 1, day: d.day, hour: d.hour)`.

## In a SION

A [`SION`](SION.md) holds a date as one of its kinds, `.date(Date)`,
written `.Date(seconds)` in its text, and as a timestamp in MessagePack
and tag 1 in CBOR. `sion.date` is the `Date?`.

```tsugi
let main() {
  var sion:SION = nil
  sion["born"] = .date(Date(year: 1815, month: 12, day: 10))
  say(sion)
  say(sion["born"].date)
  if let born = SION(cbor: sion.toCBOR())["born"].date { say(born.year) }
  say(sion.toJSON())
}
```

```text
["born":.Date(-0x1.21c815p+32)]
some(1815-12-10T00:00:00Z)
1815
{"born":-4861728000}
```

## What it does not have

- No time zone but UTC, and so no local time: WASI has no zone to ask
  for. A zone is read in text, and none is written.
- No text but ISO 8601: no names of months or days, and no pattern to
  write or read by.
- No week of the year and no day of the year.
- No leap seconds.
