// Insights: Feeding, Diapers and Care by day, week or month, each figure compared with the period
// before. Port of App/InsightsView.swift and App/InsightCharts.swift.
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { duration } from "../../data/format";
import { useEntries } from "../../data/log";
import { addDays } from "../../data/queries";
import { ounces, usesMetric, volume, volumeUnit } from "../../data/units";
import {
    Card,
    countAxis,
    Heatmap,
    lighter,
    LinkRow,
    minutesAxis,
    number,
    shortHour,
    SideBalance,
    StackedBars,
    type Bar,
} from "../../features/insights/charts";
import * as S from "../../features/insights/stats";
import { Hairline, Segmented, useNow } from "../../ui/components";
import { Icon, Text, usePalette, type Glyph } from "../../ui/theme";

type Topic = "Feeding" | "Diapers" | "Care";
const TOPICS: Topic[] = ["Feeding", "Diapers", "Care"];
const DAY = 86_400_000;

export default function Insights() {
    const c = usePalette();
    const insets = useSafeAreaInsets();
    const log = useEntries();
    const now = useNow(60_000);
    const [topic, setTopic] = useState<Topic>("Feeding");
    const [period, setPeriod] = useState<S.Period>("week");
    const [anchor, setAnchor] = useState(() => Date.now());

    const view = useMemo(() => {
        const interval = S.periodInterval(period, anchor);
        const previous = S.periodInterval(
            period,
            S.shiftPeriod(period, anchor, -1),
        );
        // Today so far is compared with yesterday up to the same time of day, not all of yesterday.
        const partialDay = period === "day" && S.contains(interval, now);
        const comparison = partialDay
            ? {
                  start: previous.start,
                  end: previous.start + (now - interval.start),
              }
            : previous;
        const data = S.insightData(
            log,
            { start: previous.start - DAY, end: interval.end },
            now,
        );
        return {
            interval,
            data,
            compare: new Comparison(
                partialDay ? "this time yesterday" : S.previousName(period),
                period !== "day",
                S.totals(interval, data),
                S.totals(comparison, data),
            ),
        };
    }, [log, period, anchor, now]);

    const isCurrent = S.contains(view.interval, now);
    const step = (n: number) => {
        const next = S.shiftPeriod(period, anchor, n);
        if (n > 0 && S.periodInterval(period, next).start > now) return;
        Haptics.selectionAsync().catch(() => undefined);
        setAnchor(next);
    };

    return (
        <View
            style={{
                flex: 1,
                backgroundColor: c.paper,
                paddingTop: insets.top,
            }}
        >
            <ScrollView
                contentInsetAdjustmentBehavior="automatic"
                contentContainerStyle={{
                    paddingTop: 8,
                    paddingHorizontal: 20,
                    paddingBottom: 32,
                }}
            >
                <Text
                    variant="largeTitle"
                    weight={700}
                    accessibilityRole="header"
                    style={{ marginBottom: 12 }}
                >
                    Insights
                </Text>
                {log.length === 0 ? (
                    <View
                        style={{ alignItems: "center", paddingTop: 80, gap: 8 }}
                    >
                        <Text variant="title3" weight={600}>
                            No data yet
                        </Text>
                        <Text
                            variant="subheadline"
                            tone="secondary"
                            style={{ textAlign: "center" }}
                        >
                            Charts appear once you log a few feeds and diapers.
                        </Text>
                    </View>
                ) : (
                    <>
                        <View style={{ gap: 14, marginBottom: 8 }}>
                            <TopicTabs topic={topic} onChange={setTopic} />
                            <Segmented
                                label="Period"
                                options={S.PERIODS}
                                value={period}
                                onChange={setPeriod}
                            />
                            <View
                                style={{
                                    flexDirection: "row",
                                    alignItems: "center",
                                }}
                            >
                                <NavButton
                                    glyph="previous"
                                    label="Previous"
                                    onPress={() => step(-1)}
                                />
                                <View
                                    style={{
                                        flex: 1,
                                        alignItems: "center",
                                        gap: 2,
                                    }}
                                >
                                    <Text variant="body" weight={600}>
                                        {S.periodTitle(
                                            period,
                                            view.interval,
                                            now,
                                        )}
                                    </Text>
                                    {!isCurrent && (
                                        <Pressable
                                            onPress={() =>
                                                setAnchor(Date.now())
                                            }
                                            accessibilityRole="button"
                                            hitSlop={8}
                                        >
                                            <Text
                                                variant="footnote"
                                                color={c.moss}
                                            >
                                                Jump to now
                                            </Text>
                                        </Pressable>
                                    )}
                                </View>
                                <NavButton
                                    glyph="chevron"
                                    label="Next"
                                    onPress={() => step(1)}
                                    disabled={isCurrent}
                                />
                            </View>
                        </View>
                        {topic === "Feeding" && (
                            <Feeding
                                period={period}
                                interval={view.interval}
                                data={view.data}
                                c={view.compare}
                            />
                        )}
                        {topic === "Diapers" && (
                            <Diapers
                                period={period}
                                interval={view.interval}
                                data={view.data}
                                c={view.compare}
                            />
                        )}
                        {topic === "Care" && (
                            <Care
                                period={period}
                                interval={view.interval}
                                data={view.data}
                                c={view.compare}
                            />
                        )}
                    </>
                )}
            </ScrollView>
        </View>
    );
}

// MARK: Comparison

/** The current period against the previous one, phrased for the line under each figure. */
class Comparison {
    constructor(
        readonly name: string,
        readonly perDay: boolean,
        readonly current: S.Totals,
        readonly previous: S.Totals,
    ) {}
    get div() {
        return this.perDay ? this.current.summary.days : 1;
    }
    get pdiv() {
        return this.perDay ? this.previous.summary.days : 1;
    }
    /** Counts for the whole period are only compared when both periods cover the same time. */
    get sameLength() {
        return (
            Math.abs(this.current.summary.days - this.previous.summary.days) <=
            0.01
        );
    }
    delta(
        now: number | null,
        before: number | null,
        format: (v: number) => string,
        minimum = 0.05,
        had = true,
    ) {
        if (!had || now === null || before === null) return null;
        const d = now - before;
        if (Math.abs(d) < minimum) return `Same as ${this.name}`;
        return `${d > 0 ? "+" : "−"}${format(Math.abs(d))} vs ${this.name}`;
    }
    perDayDelta(now: number, before: number, had: boolean) {
        return this.delta(
            now / this.div,
            before / this.pdiv,
            number,
            0.05,
            had,
        );
    }
    durationDelta(now: number | null, before: number | null, had = true) {
        return this.delta(now, before, duration, 60, had);
    }
    /** Less than 1 mL or 0.05 oz reads as the same. */
    volumeDelta(now: number, before: number, had: boolean) {
        return this.delta(
            now / this.div,
            before / this.pdiv,
            volume,
            usesMetric() ? 1 : 1.5,
            had,
        );
    }
    title(base: string) {
        return this.perDay ? `${base} a day` : base;
    }
}

// MARK: Topics

type TopicProps = {
    period: S.Period;
    interval: S.Interval;
    data: S.InsightData;
    c: Comparison;
};

function Feeding({ period, interval, data, c }: TopicProps) {
    const p = usePalette();
    const s = c.current.summary,
        ps = c.previous.summary;
    const v = c.current.volumes,
        pv = c.previous.volumes;
    const rows: Stat[][] = [
        [
            {
                title: c.title("Feeds"),
                glyph: "feed",
                value: number(s.feeds / c.div),
                detail:
                    s.bottles > 0
                        ? `Incl. ${number(s.bottles / c.div)} bottle${s.bottles === 1 && !c.perDay ? "" : "s"}`
                        : undefined,
                delta: c.perDayDelta(s.feeds, ps.feeds, ps.feeds > 0),
            },
            {
                title: c.title("Nursing"),
                glyph: "clock",
                value: duration(S.totalSec(s) / c.div),
                delta: c.durationDelta(
                    S.totalSec(s) / c.div,
                    S.totalSec(ps) / c.pdiv,
                    S.totalSec(ps) > 0,
                ),
            },
        ],
        [
            {
                title: "Average nursing",
                glyph: "hourglass",
                value: s.avgFeedSec !== null ? duration(s.avgFeedSec) : "—",
                delta: c.durationDelta(s.avgFeedSec, ps.avgFeedSec),
            },
            {
                title: "Average gap",
                glyph: "gap",
                value:
                    s.avgIntervalSec !== null
                        ? duration(s.avgIntervalSec)
                        : "—",
                delta: c.durationDelta(s.avgIntervalSec, ps.avgIntervalSec),
            },
        ],
    ];
    if (v.bottles + v.pumps + pv.bottles + pv.pumps > 0)
        rows.push([
            {
                title: c.title("Bottle"),
                glyph: "bottle",
                tint: p.heather,
                value: v.bottles === 0 ? "—" : volume(v.bottleML / c.div),
                delta:
                    v.bottles === 0
                        ? null
                        : c.volumeDelta(
                              v.bottleML,
                              pv.bottleML,
                              pv.bottles > 0,
                          ),
            },
            {
                title: c.title("Pumped"),
                glyph: "pump",
                tint: p.clay,
                value: v.pumps === 0 ? "—" : volume(v.pumpedML / c.div),
                delta:
                    v.pumps === 0
                        ? null
                        : c.volumeDelta(v.pumpedML, pv.pumpedML, pv.pumps > 0),
            },
        ]);
    const inPeriod = data.feeds.filter((f) => S.contains(interval, f.start));
    const empty = s.feeds === 0 && S.totalSec(s) === 0 && v.pumps === 0;
    return (
        <View>
            <StatGrid
                rows={rows}
                footer={
                    s.longestStretchSec !== null
                        ? {
                              title: "Longest stretch between feeds",
                              glyph: "sleep",
                              value: duration(s.longestStretchSec),
                          }
                        : undefined
                }
            />
            {empty ? (
                <Nothing what="feeds" period={period} />
            ) : period === "day" ? (
                <>
                    <DayLink day={interval.start} />
                    <HourlyCard
                        title="By hour"
                        subtitle="Minutes nursing in each hour"
                        metric="nursing"
                        buckets={S.hours(interval, data)}
                        averaged={false}
                    />
                </>
            ) : (
                <>
                    <DailyFeedingCard
                        period={period}
                        interval={interval}
                        data={data}
                    />
                    {v.pumps > 0 && (
                        <DailyPumpingCard
                            period={period}
                            days={S.volumeDays(interval, data)}
                        />
                    )}
                    <HeatmapCard
                        interval={interval}
                        data={data}
                        metric="nursing"
                        period={period}
                    />
                    <HourlyCard
                        title="A typical day"
                        subtitle={`Average minutes nursing per hour this ${period}`}
                        metric="nursing"
                        buckets={S.hourProfile(interval, data)}
                        averaged
                    />
                </>
            )}
            {!empty && (
                <Card title="Left and right" subtitle="Share of nursing time">
                    <SideBalance
                        leftSec={s.leftSec}
                        rightSec={s.rightSec}
                        startedLeft={
                            inPeriod.filter((f) => f.firstSide === "left")
                                .length
                        }
                        startedRight={
                            inPeriod.filter((f) => f.firstSide === "right")
                                .length
                        }
                    />
                </Card>
            )}
        </View>
    );
}

function Diapers({ period, interval, data, c }: TopicProps) {
    const p = usePalette();
    const s = c.current.summary,
        ps = c.previous.summary;
    const had = ps.diapers > 0;
    return (
        <View>
            <StatGrid
                rows={[
                    [
                        {
                            title: c.title("Diapers"),
                            glyph: "number",
                            value: number(s.diapers / c.div),
                            delta: c.perDayDelta(s.diapers, ps.diapers, had),
                        },
                        {
                            title: "Longest without poop",
                            glyph: "hourglass",
                            value:
                                s.longestPoopGapSec !== null
                                    ? duration(s.longestPoopGapSec)
                                    : "—",
                            delta: c.durationDelta(
                                s.longestPoopGapSec,
                                ps.longestPoopGapSec,
                            ),
                        },
                    ],
                    [
                        {
                            title: c.title("Pee"),
                            glyph: "pee",
                            tint: p.rain,
                            value: number(s.pee / c.div),
                            delta: c.perDayDelta(s.pee, ps.pee, had),
                        },
                        {
                            title: c.title("Poop"),
                            glyph: "poop",
                            tint: p.bark,
                            value: number(s.poop / c.div),
                            delta: c.perDayDelta(s.poop, ps.poop, had),
                        },
                    ],
                ]}
            />
            {s.diapers === 0 ? (
                <Nothing what="diapers" period={period} />
            ) : period === "day" ? (
                <>
                    <DayLink day={interval.start} />
                    <HourlyCard
                        title="By hour"
                        subtitle="Diapers in each hour"
                        metric="diapers"
                        buckets={S.hours(interval, data)}
                        averaged={false}
                    />
                </>
            ) : (
                <>
                    <DailyDiaperCard
                        period={period}
                        days={S.days(interval, data)}
                    />
                    <HeatmapCard
                        interval={interval}
                        data={data}
                        metric="diapers"
                        period={period}
                    />
                    <HourlyCard
                        title="A typical day"
                        subtitle={`Average diapers per hour this ${period}`}
                        metric="diapers"
                        buckets={S.hourProfile(interval, data)}
                        averaged
                    />
                </>
            )}
        </View>
    );
}

function Care({ period, interval, data, c }: TopicProps) {
    const p = usePalette();
    const t = c.current.care,
        pt = c.previous.care;
    const had = pt.tummySessions > 0;
    const none = t.tummySessions === 0;
    if (t.tummySessions + t.baths + pt.tummySessions + pt.baths === 0)
        return (
            <View
                style={{ alignItems: "center", paddingVertical: 48, gap: 10 }}
            >
                <Icon name="tummyTime" size={34} color={p.tertiary} />
                <Text variant="subheadline" weight={500}>
                    No tummy time or baths{" "}
                    {period === "day" ? "this day" : `this ${period}`}
                </Text>
                <Text
                    variant="footnote"
                    tone="secondary"
                    style={{ textAlign: "center" }}
                >
                    Start tummy time or log a bath from Today, or from the +
                    menu.
                </Text>
            </View>
        );
    return (
        <View>
            <StatGrid
                rows={[
                    [
                        {
                            title: c.title("Tummy time"),
                            glyph: "tummyTime",
                            value: none ? "—" : duration(t.tummySec / c.div),
                            delta: none
                                ? null
                                : c.durationDelta(
                                      t.tummySec / c.div,
                                      pt.tummySec / c.pdiv,
                                      had,
                                  ),
                        },
                        {
                            title: c.title("Sessions"),
                            glyph: "repeat",
                            value: none ? "—" : number(t.tummySessions / c.div),
                            delta: none
                                ? null
                                : c.perDayDelta(
                                      t.tummySessions,
                                      pt.tummySessions,
                                      had,
                                  ),
                        },
                    ],
                    [
                        {
                            title: "Longest tummy time",
                            glyph: "hourglass",
                            value: none ? "—" : duration(t.longestTummySec),
                            delta: none
                                ? null
                                : c.durationDelta(
                                      t.longestTummySec,
                                      pt.longestTummySec,
                                      had,
                                  ),
                        },
                        // A count for the whole period ("0.3 baths a day" reads oddly).
                        {
                            title: t.baths === 1 ? "Bath" : "Baths",
                            glyph: "bath",
                            value: String(t.baths),
                            delta: c.sameLength
                                ? c.delta(t.baths, pt.baths, number, 1)
                                : null,
                        },
                    ],
                ]}
            />
            {period === "day" ? (
                <DayLink day={interval.start} />
            ) : (
                !none && (
                    <DailyTummyCard
                        period={period}
                        days={S.careDays(interval, data)}
                    />
                )
            )}
        </View>
    );
}

// MARK: Pieces

function TopicTabs({
    topic,
    onChange,
}: {
    topic: Topic;
    onChange: (t: Topic) => void;
}) {
    const c = usePalette();
    return (
        <View
            style={{ flexDirection: "row", gap: 24 }}
            accessibilityRole="tablist"
        >
            {TOPICS.map((t) => {
                const selected = t === topic;
                return (
                    <Pressable
                        key={t}
                        accessibilityRole="tab"
                        accessibilityState={{ selected }}
                        onPress={() => {
                            if (!selected)
                                Haptics.selectionAsync().catch(() => undefined);
                            onChange(t);
                        }}
                        style={{
                            paddingVertical: 6,
                            borderBottomWidth: 2,
                            borderBottomColor: selected ? c.ink : "transparent",
                        }}
                    >
                        <Text
                            variant="title3"
                            weight={600}
                            color={selected ? c.ink : c.tertiary}
                        >
                            {t}
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

function NavButton({
    glyph,
    label,
    onPress,
    disabled,
}: {
    glyph: Glyph;
    label: string;
    onPress: () => void;
    disabled?: boolean;
}) {
    const c = usePalette();
    return (
        <Pressable
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled }}
            style={({ pressed }) => ({
                width: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
                opacity: disabled ? 0.3 : pressed ? 0.6 : 1,
            })}
        >
            <Icon name={glyph} size={17} color={c.ink} />
        </Pressable>
    );
}

type Stat = {
    title: string;
    glyph?: Glyph;
    tint?: string;
    value: string;
    detail?: string;
    delta: string | null;
};

/** Two figures a row, divided by hairlines, with an optional one-line footer. */
function StatGrid({
    rows,
    footer,
}: {
    rows: Stat[][];
    footer?: { title: string; glyph: Glyph; value: string };
}) {
    const c = usePalette();
    return (
        <View style={{ marginBottom: 12 }}>
            <Hairline />
            {rows.map((row, r) => (
                <View key={r}>
                    <View style={{ flexDirection: "row" }}>
                        {row.map((stat, i) => (
                            <View
                                key={stat.title}
                                style={{ flex: 1, flexDirection: "row" }}
                            >
                                {i > 0 && (
                                    <View style={{ marginRight: 16 }}>
                                        <Hairline vertical />
                                    </View>
                                )}
                                <View
                                    style={{
                                        flex: 1,
                                        paddingVertical: 14,
                                        gap: 4,
                                    }}
                                    accessible
                                    accessibilityLabel={[
                                        stat.value,
                                        stat.title,
                                        stat.detail,
                                        stat.delta,
                                    ]
                                        .filter(Boolean)
                                        .join(", ")}
                                >
                                    <Text size={28} weight={600} figures>
                                        {stat.value}
                                    </Text>
                                    <View
                                        style={{
                                            flexDirection: "row",
                                            alignItems: "center",
                                            gap: 4,
                                        }}
                                    >
                                        {stat.glyph && (
                                            <Icon
                                                name={stat.glyph}
                                                size={13}
                                                small={stat.glyph === "poop"}
                                                color={stat.tint ?? c.secondary}
                                            />
                                        )}
                                        <Text
                                            variant="footnote"
                                            tone="secondary"
                                        >
                                            {stat.title}
                                        </Text>
                                    </View>
                                    {stat.detail && (
                                        <Text
                                            variant="caption"
                                            tone="tertiary"
                                            numberOfLines={1}
                                        >
                                            {stat.detail}
                                        </Text>
                                    )}
                                    <Text
                                        variant="caption"
                                        tone="tertiary"
                                        numberOfLines={1}
                                        adjustsFontSizeToFit
                                    >
                                        {stat.delta ?? " "}
                                    </Text>
                                </View>
                            </View>
                        ))}
                    </View>
                    <Hairline />
                </View>
            ))}
            {footer && (
                <View>
                    <View
                        style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 6,
                            paddingVertical: 14,
                        }}
                    >
                        <Icon
                            name={footer.glyph}
                            size={14}
                            color={c.secondary}
                        />
                        <Text
                            variant="subheadline"
                            tone="secondary"
                            style={{ flex: 1 }}
                        >
                            {footer.title}
                        </Text>
                        <Text variant="subheadline" figures>
                            {footer.value}
                        </Text>
                    </View>
                    <Hairline />
                </View>
            )}
        </View>
    );
}

/** No charts for a period with nothing logged: an empty chart reads as a broken one. */
function Nothing({ what, period }: { what: string; period: S.Period }) {
    return (
        <Text
            variant="subheadline"
            tone="secondary"
            style={{ paddingVertical: 24 }}
        >
            No {what} logged {period === "day" ? "this day" : `this ${period}`}.
        </Text>
    );
}

function DayLink({ day }: { day: number }) {
    return (
        <Card
            title="Timeline"
            subtitle="Every entry of the day, drawn to scale"
        >
            <LinkRow
                title="Open the day"
                subtitle="Feeds, diapers and the rest, hour by hour"
                onPress={() =>
                    router.push({
                        pathname: "/day",
                        params: { day: String(day) },
                    })
                }
            />
        </Card>
    );
}

// MARK: Cards

const weekday = (t: number) =>
    new Date(t).toLocaleDateString([], { weekday: "short" });
const monthDay = (t: number) =>
    new Date(t).toLocaleDateString([], { month: "short", day: "numeric" });
const dayTitle = (t: number) =>
    new Date(t).toLocaleDateString([], {
        weekday: "short",
        month: "short",
        day: "numeric",
    });
/** Week: every day. Month: one label a week, never past the 28th (it would run off the edge). */
const dayLabel = (period: S.Period, t: number, i: number) =>
    period === "week"
        ? weekday(t)
        : i % 7 === 0 && new Date(t).getDate() < 29
          ? monthDay(t)
          : "";
const plural = (n: number, one: string, many: string) =>
    `${n} ${n === 1 ? one : many}`;
const displayVolume = (mL: number) => (usesMetric() ? mL : ounces(mL));

function DailyFeedingCard({
    period,
    interval,
    data,
}: {
    period: S.Period;
    interval: S.Interval;
    data: S.InsightData;
}) {
    const c = usePalette();
    const days = S.days(interval, data);
    const vols = S.volumeDays(interval, data);
    const hasBottles = vols.some((v) => v.bottles > 0);
    const [metric, setMetric] = useState<"feeds" | "time" | "volume">("feeds");
    const shown = metric === "volume" && !hasBottles ? "feeds" : metric;
    const formula = lighter(c.heather, 0.45);
    const label = (i: number) => dayLabel(period, days[i].day, i);

    let bars: Bar[];
    let axis;
    let legend;
    let subtitle;
    if (shown === "feeds") {
        bars = days.map((b, i) => ({
            label: label(i),
            stacks: [
                { value: b.feeds, color: c.ink },
                { value: b.bottles, color: c.heather },
            ],
        }));
        axis = countAxis(Math.max(...days.map((b) => b.feeds + b.bottles)));
        legend = hasBottles
            ? [
                  { color: c.ink, title: "Nursing" },
                  { color: c.heather, title: "Bottle" },
              ]
            : undefined;
        subtitle = hasBottles
            ? "Nursing sessions and bottles"
            : "Nursing sessions";
    } else if (shown === "time") {
        bars = days.map((b, i) => ({
            label: label(i),
            stacks: [
                { value: b.leftMin, color: c.pine },
                { value: b.rightMin, color: c.amber },
            ],
        }));
        axis = minutesAxis(
            Math.max(60, ...days.map((b) => b.leftMin + b.rightMin)),
        );
        legend = [
            { color: c.pine, title: "Left" },
            { color: c.amber, title: "Right" },
        ];
        subtitle = "Minutes nursing on each side";
    } else {
        bars = vols.map((v, i) => ({
            label: label(i),
            stacks: [
                { value: displayVolume(v.breastMilkML), color: c.heather },
                { value: displayVolume(v.formulaML), color: formula },
            ],
        }));
        axis = countAxis(
            Math.max(
                ...vols.map((v) => displayVolume(v.breastMilkML + v.formulaML)),
            ),
        );
        legend = [
            { color: c.heather, title: "Breast milk" },
            { color: formula, title: "Formula" },
        ];
        subtitle = `Bottle ${volumeUnit()} by contents`;
    }

    const callout = (i: number) => {
        const b = days[i],
            v = vols[i];
        if (shown === "feeds")
            return {
                title: dayTitle(b.day),
                lines: [
                    { color: c.ink, text: `${b.feeds} nursing` },
                    ...(hasBottles
                        ? [
                              {
                                  color: c.heather,
                                  text: plural(b.bottles, "bottle", "bottles"),
                              },
                          ]
                        : []),
                ],
            };
        if (shown === "time")
            return {
                title: dayTitle(b.day),
                lines: [
                    {
                        color: c.ink,
                        text: `${duration((b.leftMin + b.rightMin) * 60)} nursing`,
                    },
                    { color: c.pine, text: `Left ${duration(b.leftMin * 60)}` },
                    {
                        color: c.amber,
                        text: `Right ${duration(b.rightMin * 60)}`,
                    },
                ],
            };
        return {
            title: dayTitle(v.day),
            lines: [
                {
                    color: c.ink,
                    text: `${volume(v.breastMilkML + v.formulaML)} · ${plural(v.bottles, "bottle", "bottles")}`,
                },
                {
                    color: c.heather,
                    text: `Breast milk ${volume(v.breastMilkML)}`,
                },
                { color: formula, text: `Formula ${volume(v.formulaML)}` },
            ],
        };
    };

    return (
        <Card
            title="Feeding by day"
            subtitle={subtitle}
            accessory={
                <View style={{ width: hasBottles ? 210 : 140 }}>
                    <Segmented
                        label="Show"
                        value={shown}
                        onChange={setMetric}
                        options={[
                            { value: "feeds", title: "Feeds" },
                            { value: "time", title: "Time" },
                            ...(hasBottles
                                ? [
                                      {
                                          value: "volume" as const,
                                          title: "Volume",
                                      },
                                  ]
                                : []),
                        ]}
                    />
                </View>
            }
        >
            <StackedBars
                bars={bars}
                axis={axis}
                legend={legend}
                callout={callout}
                height={200}
                accessibilityLabel={`Feeding by day, ${subtitle.toLowerCase()}`}
            />
        </Card>
    );
}

function DailyDiaperCard({
    period,
    days,
}: {
    period: S.Period;
    days: S.DayBucket[];
}) {
    const c = usePalette();
    return (
        <Card
            title="Diapers by day"
            subtitle="A pee + poop diaper counts toward both"
        >
            <StackedBars
                bars={days.map((b, i) => ({
                    label: dayLabel(period, b.day, i),
                    stacks: [
                        { value: b.pee, color: c.rain },
                        { value: b.poop, color: c.bark },
                    ],
                }))}
                axis={countAxis(Math.max(...days.map((b) => b.pee + b.poop)))}
                legend={[
                    { color: c.rain, title: "Pee" },
                    { color: c.bark, title: "Poop" },
                ]}
                callout={(i) => ({
                    title: dayTitle(days[i].day),
                    lines: [
                        { color: c.rain, text: `${days[i].pee} pee` },
                        { color: c.bark, text: `${days[i].poop} poop` },
                    ],
                })}
                accessibilityLabel="Diapers by day, pee and poop"
            />
        </Card>
    );
}

function DailyPumpingCard({
    period,
    days,
}: {
    period: S.Period;
    days: S.VolumeDay[];
}) {
    const c = usePalette();
    return (
        <Card
            title="Pumping by day"
            subtitle={`Total ${volumeUnit()} pumped a day`}
        >
            <StackedBars
                bars={days.map((b, i) => ({
                    label: dayLabel(period, b.day, i),
                    stacks: [
                        { value: displayVolume(b.pumpedML), color: c.clay },
                    ],
                }))}
                axis={countAxis(
                    Math.max(...days.map((b) => displayVolume(b.pumpedML))),
                )}
                callout={(i) => ({
                    title: dayTitle(days[i].day),
                    lines: [
                        {
                            color: c.clay,
                            text: `${volume(days[i].pumpedML)} · ${plural(days[i].pumps, "session", "sessions")}`,
                        },
                    ],
                })}
                height={180}
                accessibilityLabel="Pumping by day"
            />
        </Card>
    );
}

function DailyTummyCard({
    period,
    days,
}: {
    period: S.Period;
    days: S.CareDay[];
}) {
    const c = usePalette();
    return (
        <Card title="Tummy time by day" subtitle="Minutes a day">
            <StackedBars
                bars={days.map((b, i) => ({
                    label: dayLabel(period, b.day, i),
                    stacks: [{ value: b.tummySec / 60, color: c.ink }],
                }))}
                axis={minutesAxis(
                    Math.max(10, ...days.map((b) => b.tummySec / 60)),
                )}
                callout={(i) => {
                    const b = days[i];
                    return {
                        title: dayTitle(b.day),
                        lines: [
                            {
                                color: c.ink,
                                text: `${duration(b.tummySec)} · ${plural(b.tummySessions, "time", "times")}`,
                            },
                            ...(b.baths > 0
                                ? [
                                      {
                                          color: c.tertiary,
                                          text:
                                              b.baths === 1
                                                  ? "Bath"
                                                  : `${b.baths} baths`,
                                      },
                                  ]
                                : []),
                        ],
                    };
                }}
                height={180}
                accessibilityLabel="Tummy time by day, minutes"
            />
        </Card>
    );
}

function HourlyCard({
    title,
    subtitle,
    metric,
    buckets,
    averaged,
}: {
    title: string;
    subtitle: string;
    metric: S.HeatMetric;
    buckets: S.HourBucket[];
    averaged: boolean;
}) {
    const c = usePalette();
    const label = (h: number) => (h % 6 === 0 ? shortHour(h) : "");
    const nursing = metric === "nursing";
    const bars = buckets.map((b, h) => ({
        label: label(h),
        stacks: nursing
            ? [
                  { value: b.leftMin, color: c.pine },
                  { value: b.rightMin, color: c.amber },
              ]
            : [
                  { value: b.pee, color: c.rain },
                  { value: b.poop, color: c.bark },
              ],
    }));
    const axis = nursing
        ? minutesAxis(
              Math.max(10, ...buckets.map((b) => b.leftMin + b.rightMin)),
          )
        : countAxis(Math.max(...buckets.map((b) => b.pee + b.poop)));
    return (
        <Card title={title} subtitle={subtitle}>
            <StackedBars
                bars={bars}
                axis={axis}
                legend={
                    nursing
                        ? [
                              { color: c.pine, title: "Left" },
                              { color: c.amber, title: "Right" },
                          ]
                        : [
                              { color: c.rain, title: "Pee" },
                              { color: c.bark, title: "Poop" },
                          ]
                }
                callout={(h) => {
                    const b = buckets[h];
                    const range = `${shortHour(h)}–${shortHour(h + 1)}${averaged ? " · avg" : ""}`;
                    return nursing
                        ? {
                              title: range,
                              lines: [
                                  {
                                      color: c.pine,
                                      text: `Left ${duration(b.leftMin * 60)}`,
                                  },
                                  {
                                      color: c.amber,
                                      text: `Right ${duration(b.rightMin * 60)}`,
                                  },
                                  {
                                      color: c.ink,
                                      text: `${number(b.feeds)} started`,
                                  },
                              ],
                          }
                        : {
                              title: range,
                              lines: [
                                  {
                                      color: c.rain,
                                      text: `${number(b.pee)} pee`,
                                  },
                                  {
                                      color: c.bark,
                                      text: `${number(b.poop)} poop`,
                                  },
                              ],
                          };
                }}
                accessibilityLabel={`${title}, ${subtitle.toLowerCase()}`}
            />
        </Card>
    );
}

function HeatmapCard({
    interval,
    data,
    metric,
    period,
}: {
    interval: S.Interval;
    data: S.InsightData;
    metric: S.HeatMetric;
    period: S.Period;
}) {
    const c = usePalette();
    const days: number[] = [];
    for (let d = interval.start; d < interval.end; d = addDays(d, 1))
        days.push(d);
    return (
        <Card
            title="Time of day"
            subtitle={
                metric === "nursing"
                    ? "Minutes nursing in each hour"
                    : "Diapers in each hour"
            }
        >
            <Heatmap
                days={days}
                cells={S.heatmap(interval, data, metric)}
                base={metric === "nursing" ? c.ink : c.bark}
                dayLabel={(d, i) => dayLabel(period, d, i)}
            />
        </Card>
    );
}
