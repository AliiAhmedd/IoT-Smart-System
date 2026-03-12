import { useAuth } from "@/contexts/AuthContext";
import { useBranch } from "@/contexts/BranchContext";
import { useDomain } from "@/contexts/DomainContext";
import { useRooms } from "@/contexts/RoomContext";
import { useVisitors } from "@/contexts/VisitorContext";
import { SERVER_URL } from "@/data/config";
import React, { useEffect, useMemo, useState } from "react";
import {
  LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type OccupancyBreach = {
  roomID: number;
  roomName: string;
  currentOccupancy: number;
  maxOccupancy: number;
  occupancyPercent: number;
};
type SensorInfo = {
  id: string;
  sensorCategory: "room" | "staff";
  staffID?: number;
  roomID?: number;
  battery: number;
  location: string;
  lastSeen?: string;
};

type TemperatureBreach = {
  roomID: number;
  roomName: string;
  temperature: number;
};
type AnimalType = {
  animalID: number;
  name: string;
  minSafeTemperature: number;
  maxSafeTemperature: number;
  createdAt?: string;
};
type TemperatureBucket = {
  timestamp: string;
  averageTemperature: number | null;
};
type OccupancyBucket = {
  timestamp: string;
  occupancy: number;
};
type PicoBucket = {
  timestamp: string;
  humidity: number | null;
  pressure: number | null;
  soundLevel: number | null;
  lightR: number | null;
  lightG: number | null;
  lightB: number | null;
  lightC: number | null;
};

const CHART_PADDING = 10;

type VisitorLogRow = {
  roomID: number | null;
  checkInTime: string;
  checkOutTime: string | null;
};

type LineSeries = {
  id: string;
  label: string;
  color: string;
  values: Array<number | null>;
  visible: boolean;
};

function computePoints(
  values: Array<number | null>,
  width: number,
  height: number,
  minValue: number,
  maxValue: number,
) {
  if (values.length === 0) return [];
  const range = maxValue - minValue || 1;
  return values.map((value, index) => {
    const isValid = Number.isFinite(value);
    const x =
      values.length === 1
        ? width / 2
        : CHART_PADDING +
          (index / (values.length - 1)) * (width - CHART_PADDING * 2);
    const safeValue = isValid ? (value as number) : minValue;
    const y =
      height -
      CHART_PADDING -
      ((safeValue - minValue) / range) * (height - CHART_PADDING * 2);
    return { x, y, isValid };
  });
}

function computeXAxisX(index: number, count: number, width: number) {
  if (count <= 1) return width / 2;
  return CHART_PADDING + (index / (count - 1)) * (width - CHART_PADDING * 2);
}

function formatBucketTimestamp(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

function buildBucketStarts(timeRange: "1d" | "7d" | "14d" | "1m") {
  const now = new Date();
  const starts: Date[] = [];
  let bucketType: "hour" | "day" = "day";

  if (timeRange === "1d") {
    bucketType = "hour";
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    for (let i = 0; i < 24; i += 1) {
      const entry = new Date(start);
      entry.setHours(start.getHours() + i);
      starts.push(entry);
    }
    return { bucketType, starts };
  }

  if (timeRange === "7d") {
    const start = new Date(now);
    const dayOfWeek = (start.getDay() + 6) % 7;
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - dayOfWeek);
    for (let i = 0; i < 7; i += 1) {
      const entry = new Date(start);
      entry.setDate(start.getDate() + i);
      starts.push(entry);
    }
    return { bucketType, starts };
  }

  if (timeRange === "1m") {
    const start = new Date(now);
    const daysInRange = start.getDate();
    start.setHours(0, 0, 0, 0);
    start.setDate(1);
    for (let i = 0; i < daysInRange; i += 1) {
      const entry = new Date(start);
      entry.setDate(start.getDate() + i);
      starts.push(entry);
    }
    return { bucketType, starts };
  }

  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 13);
  for (let i = 0; i < 14; i += 1) {
    const entry = new Date(start);
    entry.setDate(start.getDate() + i);
    starts.push(entry);
  }
  return { bucketType, starts };
}

function DualLineChart({
  series,
  width,
  height = 140,
  minValue,
  maxValue,
}: {
  series: LineSeries[];
  width: number;
  height?: number;
  minValue?: number;
  maxValue?: number;
}) {
  const visibleSeries = series.filter(
    (item) => item.visible && item.values.length > 0,
  );
  if (visibleSeries.length === 0 || width <= 0) {
    return (
      <View style={[styles.lineChart, { width, height }]}>
        <Text style={styles.emptyText}>No data for selected filters</Text>
      </View>
    );
  }

  const allValues = visibleSeries.flatMap((item) => item.values);
  const min = minValue ?? Math.min(...allValues);
  const max = maxValue ?? Math.max(...allValues);

  return (
    <View style={[styles.lineChart, { width, height }]}>
      {visibleSeries.map((item) => {
        const points = computePoints(item.values, width, height, min, max);
        return points.map((point, index) => {
          if (index === 0) return null;
          const prev = points[index - 1];
          if (!point.isValid || !prev.isValid) return null;
          const dx = point.x - prev.x;
          const dy = point.y - prev.y;
          const length = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx) + "rad";
          return (
            <View
              key={`${item.id}-line-${index}`}
              style={[
                styles.lineSegment,
                {
                  width: length,
                  left: prev.x,
                  top: prev.y - 1,
                  transform: [
                    { translateX: -length / 2 },
                    { rotateZ: angle },
                    { translateX: length / 2 },
                  ],
                  backgroundColor: item.color,
                },
              ]}
            />
          );
        });
      })}
      {visibleSeries.map((item) => {
        const points = computePoints(
          item.values,
          width,
          height,
          minValue,
          maxValue,
        );
        return points.map((point, index) => {
          if (!point.isValid) return null;
          return (
            <View
              key={`${item.id}-point-${index}`}
              style={[
                styles.linePoint,
                {
                  backgroundColor: item.color,
                  left: point.x - 3,
                  top: point.y - 3,
                },
              ]}
            />
          );
        });
      })}
    </View>
  );
}

function formatXAxisLabel(
  iso: string | null,
  timeRange: "1d" | "7d" | "14d" | "1m",
  index: number,
  fallback: string,
) {
  if (!iso) return fallback;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return fallback;

  if (timeRange === "1d") {
    return String(index);
  }

  if (timeRange === "7d") {
    const weekday = date.toLocaleDateString("en-US", { weekday: "long" });
    return weekday;
  }

  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  if (timeRange === "14d") {
    return `${month}-${day}`;
  }

  const monthName = date.toLocaleDateString("en-US", { month: "short" });
  return `${monthName} ${Number(day)}`;
}

function pickAxisLabels(labels: string[], maxLabels = 6) {
  if (labels.length <= maxLabels) {
    return labels.map((label, index) => ({ index, label }));
  }
  const results: Array<{ index: number; label: string }> = [];
  const step = (labels.length - 1) / (maxLabels - 1);
  for (let i = 0; i < maxLabels; i += 1) {
    const index = Math.round(i * step);
    const label = labels[index];
    if (!results.some((item) => item.index === index)) {
      results.push({ index, label });
    }
  }
  return results;
}

function buildHistoricalCsv(
  labels: string[],
  temperatureValues: number[],
  occupancyValues: number[],
) {
  const header = ["timestamp", "temperature", "occupancy_visits"];
  const rows = [header.join(",")];
  const maxLen = Math.max(
    labels.length,
    temperatureValues.length,
    occupancyValues.length,
  );
  for (let i = 0; i < maxLen; i += 1) {
    const label = labels[i] ?? "";
    const temp = temperatureValues[i];
    const occ = occupancyValues[i];
    const tempCell = Number.isFinite(temp) ? String(temp) : "";
    const occCell = Number.isFinite(occ) ? String(occ) : "";
    rows.push([label, tempCell, occCell].join(","));
  }
  return rows.join("\n");
}

function downloadCsv(filename: string, csv: string) {
  if (Platform.OS !== "web") {
    return;
  }
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function AdminDashboard() {
  const { user, signOut } = useAuth();
  const { activeVisitors, visitorLogs, getActiveVisitors } = useVisitors();
  const { rooms } = useRooms();
  const { activeBranch, branches, setActiveBranch } = useBranch();
  const [occupancyLogs, setOccupancyLogs] = useState<VisitorLogRow[]>([]);
  const [temperatureBuckets, setTemperatureBuckets] = useState<
    TemperatureBucket[]
  >([]);
  const [picoBuckets, setPicoBuckets] = useState<PicoBucket[]>([]);
  const [selectedBranch, setSelectedBranch] = useState(activeBranch);
  const [selectedRoomId, setSelectedRoomId] = useState<"all" | string>("all");
  const [timeRange, setTimeRange] = useState<"1d" | "7d" | "14d" | "1m">("14d");
  const [showTemperatureLine, setShowTemperatureLine] = useState(true);
  const [showOccupancyLine, setShowOccupancyLine] = useState(true);
  const [showSoundLine, setShowSoundLine] = useState(false);
  const [showHumidityLine, setShowHumidityLine] = useState(false);
  const [showPressureLine, setShowPressureLine] = useState(false);
  const [showLightLine, setShowLightLine] = useState(false);
  const [temperatureUnit, setTemperatureUnit] = useState<"C" | "F">("C");
  const [chartWidth, setChartWidth] = useState(0);
  const [thresholds, setThresholds] = useState({
    occupancyPercent: 85,
    maxTemperature: 26,
  });
  const [occupancyInput, setOccupancyInput] = useState("85");
  const [temperatureInput, setTemperatureInput] = useState("26");
  const [thresholdBreaches, setThresholdBreaches] = useState<{
    occupancy: OccupancyBreach[];
    temperature: TemperatureBreach[];
  }>({ occupancy: [], temperature: [] });
  const [historicalLoading, setHistoricalLoading] = useState(true);
  const [historicalError, setHistoricalError] = useState<string | null>(null);
  const [savingThresholds, setSavingThresholds] = useState(false);
  const [thresholdError, setThresholdError] = useState<string | null>(null);
  const [animalTypes, setAnimalTypes] = useState<AnimalType[]>([]);
  const [animalNameInput, setAnimalNameInput] = useState("");
  const [animalMinTempInput, setAnimalMinTempInput] = useState("");
  const [animalMaxTempInput, setAnimalMaxTempInput] = useState("");
  const [animalTypeError, setAnimalTypeError] = useState<string | null>(null);
  const [animalTypeLoading, setAnimalTypeLoading] = useState(false);
  const [animalTypeSaving, setAnimalTypeSaving] = useState(false);
  const [telegramSettings, setTelegramSettings] = useState({
    adminChatId: "",
    staffChatId: "",
  });
  const [telegramError, setTelegramError] = useState<string | null>(null);
  const [telegramLoading, setTelegramLoading] = useState(false);
  const [telegramSaving, setTelegramSaving] = useState(false);
  const [telegramTesting, setTelegramTesting] = useState(false);
  const [demoSeedLoading, setDemoSeedLoading] = useState(false);
  const [demoSeedError, setDemoSeedError] = useState<string | null>(null);
  const [demoSeedSuccess, setDemoSeedSuccess] = useState<string | null>(null);
  const [adminMessage, setAdminMessage] = useState("");
  const [adminMessageError, setAdminMessageError] = useState<string | null>(
    null,
  );
  const [adminMessageSending, setAdminMessageSending] = useState(false);
  const [adminRecipients, setAdminRecipients] = useState({
    admin: false,
    staff: true,
  });

  const { domain, theme, setDomain } = useDomain();
  const [sensors, setSensors] = useState<SensorInfo[]>([]);
  const [sensorLoading, setSensorLoading] = useState(true);

  const totalRooms = rooms.length;
  const activeRooms = new Set(getActiveVisitors().map((v) => v.roomId)).size;
  const totalStaff = 5; // From user data
  const SENSOR_DISCONNECT_SECONDS = 30;
  const SENSOR_REMOVE_SECONDS = 60 * 1; // 5 minutes

  useEffect(() => {
    const loadSensors = async () => {
      try {
        setSensorLoading(true);

        const res = await fetch(`${SERVER_URL}/api/sensorInfo`);
        const data = await res.json();

        setSensors(data || []);
      } catch (err) {
        console.error("Error loading sensors:", err);
      } finally {
        setSensorLoading(false);
      }
    };

    loadSensors();

    const interval = setInterval(loadSensors, 10000); // refresh every 10s

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    setSelectedBranch(activeBranch);
  }, [activeBranch]);

  const today = new Date();
  const monthDay = today.getDate();
  const timeRangeConfig = useMemo(
    () =>
      ({
        "1d": { days: 1, bucket: "hour" },
        "7d": { days: 7, bucket: "day" },
        "14d": { days: 14, bucket: "day" },
        "1m": { days: monthDay, bucket: "day" },
      }) as const,
    [monthDay],
  );
  const parsedOccupancyDays = timeRangeConfig[timeRange].days;
  const { bucketType, starts: bucketStarts } = useMemo(
    () => buildBucketStarts(timeRange),
    [timeRange],
  );

  const roomOptions = useMemo(() => {
    const base = [{ id: "all", name: "All rooms" }];
    const mapped = rooms.map((room) => ({
      id: String(room.id),
      name: room.name,
    }));
    return base.concat(mapped);
  }, [rooms]);

  const baseBuckets = useMemo(() => {
    return bucketStarts.map((start) => ({
      timestamp: formatBucketTimestamp(start),
    }));
  }, [bucketStarts]);

  const occupancySeries = useMemo(() => {
    const allowedRoomIds =
      selectedRoomId === "all"
        ? new Set(rooms.map((room) => room.id))
        : new Set([Number(selectedRoomId)]);
    const now = new Date();
    const values = bucketStarts.map((start) => {
      const end = new Date(start);
      if (bucketType === "hour") {
        end.setHours(end.getHours() + 1);
      } else {
        end.setDate(end.getDate() + 1);
      }

      let count = 0;
      occupancyLogs.forEach((log) => {
        if (!allowedRoomIds.has(Number(log.roomID))) return;
        const checkIn = log.checkInTime ? new Date(log.checkInTime) : null;
        if (!checkIn || Number.isNaN(checkIn.getTime())) return;
        const checkOut = log.checkOutTime ? new Date(log.checkOutTime) : now;
        if (Number.isNaN(checkOut.getTime())) return;
        if (checkIn < end && checkOut >= start) {
          count += 1;
        }
      });
      return count;
    });

    return {
      labels: baseBuckets.map((bucket, index) =>
        formatXAxisLabel(bucket.timestamp, timeRange, index, `#${index + 1}`),
      ),
      values,
    };
  }, [
    bucketStarts,
    bucketType,
    occupancyLogs,
    baseBuckets,
    timeRange,
    selectedRoomId,
    rooms,
  ]);

  const temperatureSeries = useMemo(() => {
    const temperatureByTimestamp = new Map(
      temperatureBuckets.map((bucket) => [
        bucket.timestamp,
        bucket.averageTemperature,
      ]),
    );
    return {
      labels: baseBuckets.map((bucket, index) =>
        formatXAxisLabel(bucket.timestamp, timeRange, index, `#${index + 1}`),
      ),
      values: baseBuckets.map(
        (bucket) => temperatureByTimestamp.get(bucket.timestamp) ?? null,
      ),
    };
  }, [baseBuckets, temperatureBuckets, timeRange]);

  const soundSeries = useMemo(() => {
    const soundByTimestamp = new Map(
      picoBuckets.map((bucket) => [bucket.timestamp, bucket.soundLevel]),
    );
    return {
      labels: baseBuckets.map((bucket, index) =>
        formatXAxisLabel(bucket.timestamp, timeRange, index, `#${index + 1}`),
      ),
      values: baseBuckets.map(
        (bucket) => soundByTimestamp.get(bucket.timestamp) ?? null,
      ),
    };
  }, [baseBuckets, picoBuckets, timeRange]);

  const humiditySeries = useMemo(() => {
    const humidityByTimestamp = new Map(
      picoBuckets.map((bucket) => [bucket.timestamp, bucket.humidity]),
    );
    return {
      labels: baseBuckets.map((bucket, index) =>
        formatXAxisLabel(bucket.timestamp, timeRange, index, `#${index + 1}`),
      ),
      values: baseBuckets.map(
        (bucket) => humidityByTimestamp.get(bucket.timestamp) ?? null,
      ),
    };
  }, [baseBuckets, picoBuckets, timeRange]);

  const pressureSeries = useMemo(() => {
    const pressureByTimestamp = new Map(
      picoBuckets.map((bucket) => [bucket.timestamp, bucket.pressure]),
    );
    return {
      labels: baseBuckets.map((bucket, index) =>
        formatXAxisLabel(bucket.timestamp, timeRange, index, `#${index + 1}`),
      ),
      values: baseBuckets.map(
        (bucket) => pressureByTimestamp.get(bucket.timestamp) ?? null,
      ),
    };
  }, [baseBuckets, picoBuckets, timeRange]);

  const lightSeries = useMemo(() => {
    const lightByTimestamp = new Map(
      picoBuckets.map((bucket) => [bucket.timestamp, bucket.lightC]),
    );
    return {
      labels: baseBuckets.map((bucket, index) =>
        formatXAxisLabel(bucket.timestamp, timeRange, index, `#${index + 1}`),
      ),
      values: baseBuckets.map(
        (bucket) => lightByTimestamp.get(bucket.timestamp) ?? null,
      ),
    };
  }, [baseBuckets, picoBuckets, timeRange]);

  const axisLabels = useMemo(() => {
    const baseLabels =
      occupancySeries.labels.length > 0
        ? occupancySeries.labels
        : temperatureSeries.labels;
    const useAllLabels = ["1d", "7d", "14d"].includes(timeRange);
    const picked = pickAxisLabels(
      baseLabels,
      useAllLabels ? baseLabels.length : 6,
    );
    return picked.map((item) => ({
      ...item,
      x: computeXAxisX(item.index, baseLabels.length, chartWidth),
    }));
  }, [
    showTemperatureLine,
    temperatureSeries.labels,
    occupancySeries.labels,
    timeRange,
    chartWidth,
  ]);

  const chartHeight = 220;
  const convertTemperature = (value: number) =>
    temperatureUnit === "F" ? value * 1.8 + 32 : value;
  const chartSeries = useMemo(
    () => [
      {
        id: "temperature",
        label: "Temperature",
        color: "#ef4444",
        values: temperatureSeries.values.map((value) =>
          Number.isFinite(value) ? convertTemperature(value as number) : null,
        ),
        visible: showTemperatureLine,
      },
      {
        id: "sound",
        label: "Sound",
        color: "#f59e0b",
        values: soundSeries.values,
        visible: showSoundLine,
      },
      {
        id: "humidity",
        label: "Humidity",
        color: "#22c55e",
        values: humiditySeries.values,
        visible: showHumidityLine,
      },
      {
        id: "pressure",
        label: "Pressure",
        color: "#6366f1",
        values: pressureSeries.values,
        visible: showPressureLine,
      },
      {
        id: "light",
        label: "Light",
        color: "#f59e0b",
        values: lightSeries.values,
        visible: showLightLine,
      },
      {
        id: "occupancy",
        label: "Occupancy",
        color: "#16a34a",
        values: occupancySeries.values,
        visible: showOccupancyLine,
      },
    ],
    [
      occupancySeries.values,
      showOccupancyLine,
      showTemperatureLine,
      temperatureSeries.values,
      temperatureUnit,
      showSoundLine,
      soundSeries.values,
      showHumidityLine,
      humiditySeries.values,
      showPressureLine,
      pressureSeries.values,
      showLightLine,
      lightSeries.values,
    ],
  );

  const chartRange = useMemo(() => {
    const visible = chartSeries.filter(
      (item) => item.visible && item.values.length > 0,
    );
    if (visible.length === 0) return null;
    const allValues = visible
      .flatMap((item) => item.values)
      .filter((value) => Number.isFinite(value));
    if (allValues.length === 0) return null;
    let min = Math.min(...allValues);
    let max = Math.max(...allValues);
    if (min === max) {
      min -= 1;
      max += 1;
    }
    return { min, max };
  }, [chartSeries]);

  const yAxisTitle = useMemo(() => {
    const enabled = [
      showTemperatureLine,
      showOccupancyLine,
      showSoundLine,
      showHumidityLine,
      showPressureLine,
      showLightLine,
    ].filter(Boolean).length;
    if (enabled > 1) {
      return `Value (mixed)`;
    }
    if (showTemperatureLine) {
      return `Temperature (°${temperatureUnit})`;
    }
    if (showHumidityLine) {
      return "Humidity (%)";
    }
    if (showPressureLine) {
      return "Pressure";
    }
    if (showSoundLine) {
      return "Sound level";
    }
    if (showLightLine) {
      return "Light level";
    }
    return "Visits";
  }, [
    showTemperatureLine,
    showOccupancyLine,
    showSoundLine,
    showHumidityLine,
    showPressureLine,
    showLightLine,
    temperatureUnit,
  ]);

  const yAxisTicks = useMemo(() => {
    if (!chartRange) return [];
    const tickCount = 5;
    const span = chartRange.max - chartRange.min || 1;
    const useDecimals = showTemperatureLine && !showOccupancyLine;
    return Array.from({ length: tickCount }, (_, index) => {
      const value = chartRange.max - (index / (tickCount - 1)) * span;
      return useDecimals ? value.toFixed(1) : Math.round(value).toString();
    });
  }, [chartRange, showTemperatureLine, showOccupancyLine]);

  const xAxisLabelWidth = useMemo(() => {
    switch (timeRange) {
      case "1d":
        return 18;
      case "7d":
        return 70;
      case "14d":
        return 46;
      case "1m":
      default:
        return 50;
    }
  }, [timeRange]);

  const timeRangeDescriptor = useMemo(() => {
    return bucketType === "hour" ? "per hour" : "per day";
  }, [bucketType]);

  const chartTitle = useMemo(() => {
    if (showTemperatureLine && showOccupancyLine) {
      return `Occupancy & Temperature Trends (${timeRangeDescriptor})`;
    }
    if (showTemperatureLine) {
      return `Temperature Trends (${timeRangeDescriptor})`;
    }
    return `Occupancy Trends (${timeRangeDescriptor})`;
  }, [showTemperatureLine, showOccupancyLine, timeRangeDescriptor]);

  const legendItems = useMemo(() => {
    const items: Array<{ id: string; label: string; color: string }> = [];
    if (showTemperatureLine) {
      items.push({
        id: "temperature",
        label: `Temperature (°${temperatureUnit})`,
        color: "#ef4444",
      });
    }
    if (showOccupancyLine) {
      items.push({
        id: "occupancy",
        label: "Occupancy (visits)",
        color: "#16a34a",
      });
    }
    if (showSoundLine) {
      items.push({ id: "sound", label: "Sound level", color: "#f59e0b" });
    }
    if (showHumidityLine) {
      items.push({ id: "humidity", label: "Humidity (%)", color: "#22c55e" });
    }
    if (showPressureLine) {
      items.push({ id: "pressure", label: "Pressure", color: "#6366f1" });
    }
    if (showLightLine) {
      items.push({ id: "light", label: "Light", color: "#f59e0b" });
    }
    return items;
  }, [
    showTemperatureLine,
    showOccupancyLine,
    showSoundLine,
    showHumidityLine,
    showPressureLine,
    showLightLine,
    temperatureUnit,
  ]);

  const csvLabels = useMemo(() => {
    return occupancySeries.labels.length > 0
      ? occupancySeries.labels
      : temperatureSeries.labels;
  }, [temperatureSeries.labels, occupancySeries.labels]);

  useEffect(() => {
    const loadHistoricalAnalytics = async () => {
      //setHistoricalLoading(true);
      setHistoricalError(null);
      try {
        console.log("Loading data - is it here - DEBUG");
        console.log("[HIST] fetch start", new Date().toISOString(), {
          selectedBranch,
          parsedOccupancyDays,
          bucketType,
          timeRange,
          selectedRoomId,
        });
        const roomParam =
          selectedRoomId !== "all" ? `&roomId=${selectedRoomId}` : "";
        const [logsRes, temperatureRes, picoRes] = await Promise.all([
          fetch(
            `${SERVER_URL}/api/visitors/logs?days=${parsedOccupancyDays}&limit=2000&branchName=${encodeURIComponent(
              selectedBranch,
            )}${roomParam}`,
          ),
          fetch(
            `${SERVER_URL}/api/temperature/history?branchName=${encodeURIComponent(
              selectedBranch,
            )}&days=${parsedOccupancyDays}&bucket=${bucketType}&range=${timeRange}${roomParam}`,
          ),
          fetch(
            `${SERVER_URL}/api/pico/history?branchName=${encodeURIComponent(
              selectedBranch,
            )}&days=${parsedOccupancyDays}&bucket=${bucketType}&range=${timeRange}${roomParam}`,
          ),
        ]);
        const logsData = await logsRes.json();
        const temperatureData = await temperatureRes.json();
        const picoData = await picoRes.json();
        setOccupancyLogs(logsData || []);
        setTemperatureBuckets(temperatureData.buckets || []);
        setPicoBuckets(picoData.buckets || []);
      } catch (error) {
        console.error("Error loading historical analytics:", error);
        setHistoricalError("Failed to load historical analytics.");
      } finally {
        //setHistoricalLoading(false);
      }
    };

    loadHistoricalAnalytics();
    const intervalId = setInterval(loadHistoricalAnalytics, 120000); // refresh every 2 minutes 120,000 ms
    return () => clearInterval(intervalId);
  }, [
    selectedBranch,
    parsedOccupancyDays,
    bucketType,
    timeRange,
    activeVisitors.length,
    selectedRoomId,
  ]);

  useEffect(() => {
    const loadThresholds = async () => {
      setThresholdError(null);
      try {
        const res = await fetch(`${SERVER_URL}/api/settings/thresholds`);
        const data = await res.json();
        const nextThresholds = data.thresholds || thresholds;
        setThresholds(nextThresholds);
        setOccupancyInput(String(nextThresholds.occupancyPercent));
        setTemperatureInput(String(nextThresholds.maxTemperature));
        setThresholdBreaches({
          occupancy: data.occupancyBreaches || [],
          temperature: data.temperatureBreaches || [],
        });
      } catch (error) {
        console.error("Error loading thresholds:", error);
        setThresholdError("Failed to load thresholds.");
      }
    };

    loadThresholds();
  }, []);

  const loadTelegramSettings = async () => {
    setTelegramLoading(true);
    setTelegramError(null);
    try {
      const res = await fetch(`${SERVER_URL}/api/settings/telegram`);
      const data = await res.json();
      const settings = data?.settings || {};
      setTelegramSettings({
        adminChatId: settings.adminChatId || "",
        staffChatId: settings.staffChatId || "",
      });
    } catch (error) {
      console.error("Error loading telegram settings:", error);
      setTelegramError("Failed to load telegram settings.");
    } finally {
      setTelegramLoading(false);
    }
  };

  useEffect(() => {
    loadTelegramSettings();
  }, []);

  const loadAnimalTypes = async () => {
    try {
      setAnimalTypeLoading(true);
      setAnimalTypeError(null);
      const res = await fetch(`${SERVER_URL}/api/animal-types`);
      const text = await res.text();
      console.log("URL:", `${SERVER_URL}/api/animals/types`);
      console.log("STATUS:", res.status);
      console.log("HEADERS content-type:", res.headers.get("content-type"));
      console.log("BODY (first 200):", text.slice(0, 200));
      console.log("animal types sample:", text?.[0]);
      const data = JSON.parse(text);
      setAnimalTypes(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Error loading animal types:", error);
      setAnimalTypeError("Failed to load animal types.");
    } finally {
      setAnimalTypeLoading(false);
    }
  };

  useEffect(() => {
    loadAnimalTypes();
  }, []);

  const createAnimalType = async () => {
    const trimmedName = animalNameInput.trim();
    const min = Number(animalMinTempInput);
    const max = Number(animalMaxTempInput);

    if (!trimmedName || !Number.isFinite(min) || !Number.isFinite(max)) {
      setAnimalTypeError("Name, min temp, and max temp are required.");
      return;
    }

    if (min > max) {
      setAnimalTypeError("Min safe temp cannot be greater than max safe temp.");
      return;
    }
    if (animalTypes.some((animal) => animal.name === trimmedName)) {
      setAnimalTypeError(
        "Name cannot be the same as an Existing Animal - Must be Unique",
      );
    }

    try {
      setAnimalTypeSaving(true);
      setAnimalTypeError(null);
      console.log(
        `(DEBUG - dashboard.ts) Name ${trimmedName} minTemp ${min} maxTemp ${max}`,
      );
      const res = await fetch(`${SERVER_URL}/api/animal-types`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          minSafeTemperature: min,
          maxSafeTemperature: max,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAnimalTypeError(data?.error || "Failed to create animal type.");
        return;
      }

      setAnimalNameInput("");
      setAnimalMinTempInput("");
      setAnimalMaxTempInput("");
      await loadAnimalTypes();
    } catch (error) {
      console.error("Error creating animal type:", error);
      setAnimalTypeError("Failed to create animal type.");
    } finally {
      setAnimalTypeSaving(false);
    }
  };

  const saveThresholds = async () => {
    const occupancy = Number(occupancyInput);
    const maxTemperature = Number(temperatureInput);
    if (
      Number.isNaN(occupancy) ||
      Number.isNaN(maxTemperature) ||
      occupancy <= 0 ||
      occupancy > 100
    ) {
      setThresholdError("Use valid numbers (occupancy 1-100).");
      return;
    }

    setSavingThresholds(true);
    setThresholdError(null);
    try {
      const res = await fetch(`${SERVER_URL}/api/settings/thresholds`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ occupancyPercent: occupancy, maxTemperature }),
      });
      const data = await res.json();
      setThresholds(data.thresholds);
      setThresholdBreaches({
        occupancy: data.occupancyBreaches || [],
        temperature: data.temperatureBreaches || [],
      });
    } catch (error) {
      console.error("Error saving thresholds:", error);
      setThresholdError("Failed to save thresholds.");
    } finally {
      setSavingThresholds(false);
    }
  };

  const saveTelegramSettings = async () => {
    setTelegramSaving(true);
    setTelegramError(null);
    try {
      const res = await fetch(`${SERVER_URL}/api/settings/telegram`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminChatId: telegramSettings.adminChatId,
          staffChatId: telegramSettings.staffChatId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTelegramError(data?.error || "Failed to save telegram settings.");
        return;
      }
      const settings = data?.settings || {};
      setTelegramSettings({
        adminChatId: settings.adminChatId || "",
        staffChatId: settings.staffChatId || "",
      });
    } catch (error) {
      console.error("Error saving telegram settings:", error);
      setTelegramError("Failed to save telegram settings.");
    } finally {
      setTelegramSaving(false);
    }
  };

  const seedDemoAnalytics = async () => {
    setDemoSeedLoading(true);
    setDemoSeedError(null);
    setDemoSeedSuccess(null);
    try {
      const res = await fetch(`${SERVER_URL}/api/debug/seed-demo-analytics`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days: 30 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDemoSeedError(data?.error || "Failed to seed demo analytics.");
        return;
      }
      setDemoSeedSuccess(`Seeded ${data.rooms} rooms for ${data.days} days.`);
    } catch (error) {
      console.error("Error seeding demo analytics:", error);
      setDemoSeedError("Failed to seed demo analytics.");
    } finally {
      setDemoSeedLoading(false);
    }
  };

  const testTelegramSettings = async () => {
    setTelegramTesting(true);
    setTelegramError(null);
    try {
      const res = await fetch(`${SERVER_URL}/api/settings/telegram/test`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setTelegramError(data?.error || "Failed to send telegram test.");
        return;
      }
    } catch (error) {
      console.error("Error testing telegram settings:", error);
      setTelegramError("Failed to send telegram test.");
    } finally {
      setTelegramTesting(false);
    }
  };

  const sendAdminMessage = async () => {
    const trimmed = adminMessage.trim();
    const recipients = Object.entries(adminRecipients)
      .filter(([, enabled]) => enabled)
      .map(([role]) => role);

    if (!trimmed) {
      setAdminMessageError("Message is required.");
      return;
    }
    if (!recipients.length) {
      setAdminMessageError("Select at least one recipient.");
      return;
    }
    if (trimmed.length > 500) {
      setAdminMessageError("Message is too long (max 500).");
      return;
    }

    setAdminMessageSending(true);
    setAdminMessageError(null);
    try {
      const res = await fetch(`${SERVER_URL}/api/telegram/admin-message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, recipients }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAdminMessageError(data?.error || "Failed to send message.");
        return;
      }
      setAdminMessage("");
    } catch (error) {
      console.error("Error sending admin message:", error);
      setAdminMessageError("Failed to send message.");
    } finally {
      setAdminMessageSending(false);
    }
  };

  function SensorsPanel({ sensors }: { sensors: SensorInfo[] }) {
    if (sensors.length === 0) {
      return <Text style={styles.emptyText}>No sensors online</Text>;
    }

    return (
      <>
        {sensors.map((sensor) => (
          <View key={sensor.id} style={styles.sensorItem}>
            <View>
              <Text style={styles.sensorTitle}>
                {sensor.sensorCategory === "room"
                  ? `Cage Sensor – ${sensor.roomID}`
                  : "Staff Sensor"}
              </Text>

              <Text style={styles.sensorSub}>
                Battery: {sensor.battery}% • Location {sensor.location}
              </Text>
            </View>
          </View>
        ))}
      </>
    );
  }

  const getSensorStatus = (sensor: SensorInfo) => {
    if (!sensor.lastSeen) {
      return {
        status: "Disconnected",
        ageSeconds: Infinity,
      };
    }

    const last = new Date(sensor.lastSeen).getTime();
    const now = Date.now();

    const ageSeconds = (now - last) / 1000;

    if (ageSeconds > SENSOR_DISCONNECT_SECONDS) {
      return {
        status: "Disconnected",
        ageSeconds,
      };
    }

    return {
      status: "Connected",
      ageSeconds,
    };
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView}>
        <View style={styles.header}>
          <View>
            <Text style={styles.welcomeText}>
              Welcome, {user?.name || user?.email}
            </Text>
            <Text style={styles.roleText}>Administrator</Text>
            <Text style={[styles.branchText, { color: theme.primary }]}>
              {activeBranch}
            </Text>
          </View>
          <Pressable onPress={signOut} style={styles.signOutButton}>
            <Text style={styles.signOutText}>Sign Out</Text>
          </Pressable>
        </View>

        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: theme.primary }]}>
              {getActiveVisitors().length}
            </Text>
            <Text style={styles.statLabel}>Active Visitors</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: theme.primary }]}>
              {activeRooms}
            </Text>
            <Text style={styles.statLabel}>Occupied Cages</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: theme.primary }]}>
              {totalStaff}
            </Text>
            <Text style={styles.statLabel}>Staff Members</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: theme.primary }]}>
              {visitorLogs.length}
            </Text>
            <Text style={styles.statLabel}>Total Logs</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Sensors</Text>

          {sensorLoading ? (
            <Text style={styles.emptyText}>Loading sensors...</Text>
          ) : sensors.filter((sensor) => {
              if (!sensor.lastSeen) return false;

              const ageSeconds =
                (Date.now() - new Date(sensor.lastSeen).getTime()) / 1000;

              return ageSeconds < SENSOR_REMOVE_SECONDS;
            }).length === 0 ? (
            <Text style={styles.emptyText}>No active sensors</Text>
          ) : (
            sensors
              .filter((sensor) => {
                if (!sensor.lastSeen) return false;

                const ageSeconds =
                  (Date.now() - new Date(sensor.lastSeen).getTime()) / 1000;

                return ageSeconds < SENSOR_REMOVE_SECONDS;
              })
              .map((sensor) => {
                const { status } = getSensorStatus(sensor);

                const lastSeenSeconds = sensor.lastSeen
                  ? Math.floor(
                      (Date.now() - new Date(sensor.lastSeen).getTime()) / 1000,
                    )
                  : null;

                return (
                  <View key={sensor.id} style={styles.sensorItem}>
                    <View style={styles.sensorRow}>
                      <Text style={styles.sensorRoom}>
                        {sensor.sensorCategory === "room"
                          ? `Cage Sensor – ${sensor.roomID}`
                          : `Staff Sensor - ${sensor.staffID}`}
                      </Text>

                      <Text
                        style={[
                          styles.sensorStatus,
                          status === "Connected"
                            ? styles.statusOnline
                            : styles.statusOffline,
                        ]}
                      >
                        {status}
                      </Text>
                    </View>

                    <View style={styles.sensorMetaRow}>
                      <Text style={styles.sensorMeta}>
                        Battery: {sensor.battery ?? "—"}%
                      </Text>

                      {lastSeenSeconds !== null && (
                        <Text style={styles.sensorMeta}>
                          Last seen {lastSeenSeconds}s ago
                        </Text>
                      )}
                    </View>
                  </View>
                );
              })
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          {visitorLogs.slice(0, 5).length > 0 ? (
            visitorLogs.slice(0, 5).map((log) => (
              <View key={log.id} style={styles.activityItem}>
                <Text style={styles.activityText}>
                  <Text style={styles.activityName}>{log.visitorName}</Text>{" "}
                  checked {log.checkOutTime ? "out of" : "in to"} Cage{" "}
                  {log.roomId}
                </Text>
                <Text style={styles.activityTime}>
                  {log.checkInTime instanceof Date
                    ? log.checkInTime.toLocaleString()
                    : log.checkInTime}
                </Text>
              </View>
            ))
          ) : (
            <Text style={styles.emptyText}>No recent activity</Text>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Currently Active Visitors</Text>
          {getActiveVisitors().length > 0 ? (
            getActiveVisitors().map((visitor) => (
              <View key={visitor.id} style={styles.visitorItem}>
                <Text style={styles.visitorName}>{visitor.name}</Text>
                <Text style={styles.visitorPhone}>{visitor.phoneNumber}</Text>
                <Text style={styles.visitorRoom}>Cage {visitor.roomId}</Text>
                <Text style={styles.visitorTime}>
                  Since{" "}
                  {visitor.checkInTime instanceof Date
                    ? visitor.checkInTime.toLocaleTimeString()
                    : visitor.checkInTime}
                </Text>
              </View>
            ))
          ) : (
            <Text style={styles.emptyText}>No active visitors</Text>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Historical Analytics</Text>
          <View style={styles.csvRow}>
            <Pressable
              style={[styles.csvButton, { backgroundColor: theme.primary }]}
              onPress={seedDemoAnalytics}
              disabled={demoSeedLoading}
            >
              <Text style={styles.csvButtonText}>
                {demoSeedLoading ? "Seeding..." : "Seed Demo Data (1 Month)"}
              </Text>
            </Pressable>
            {demoSeedSuccess ? (
              <Text style={styles.csvHint}>{demoSeedSuccess}</Text>
            ) : null}
            {demoSeedError ? (
              <Text style={styles.errorText}>{demoSeedError}</Text>
            ) : null}
          </View>
          <View style={styles.filterGroup}>
            <Text style={styles.filterLabel}>Branch</Text>
            <View style={styles.chipRow}>
              {branches.map((branch) => (
                <Pressable
                  key={branch}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor:
                        selectedBranch === branch ? theme.primary : theme.light,
                    },
                  ]}
                  onPress={() => {
                    setSelectedBranch(branch);
                    setSelectedRoomId("all");
                    setActiveBranch(branch);
                  }}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      selectedBranch === branch
                        ? styles.filterChipTextActive
                        : null,
                    ]}
                  >
                    {branch}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.filterGroup}>
            <Text style={styles.filterLabel}>Cage</Text>
            <View style={styles.chipRow}>
              {roomOptions.map((room) => (
                <Pressable
                  key={room.id}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor:
                        selectedRoomId === room.id
                          ? theme.primary
                          : theme.light,
                    },
                  ]}
                  onPress={() => setSelectedRoomId(room.id)}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      selectedRoomId === room.id
                        ? styles.filterChipTextActive
                        : null,
                    ]}
                  >
                    {room.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.filterGroup}>
            <Text style={styles.filterLabel}>Time range</Text>
            <View style={[styles.chipRow]}>
              {[
                { id: "1d", label: "1 Day" },
                { id: "7d", label: "7 Days" },
                { id: "14d", label: "14 Days" },
                { id: "1m", label: "1 Month" },
              ].map((range) => (
                <Pressable
                  key={range.id}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor:
                        timeRange === range.id ? theme.primary : theme.light,
                    },
                  ]}
                  onPress={() => setTimeRange(range.id as typeof timeRange)}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      timeRange === range.id
                        ? styles.filterChipTextActive
                        : null,
                    ]}
                  >
                    {range.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.toggleRow}>
            <Pressable
              style={[
                styles.toggleButton,
                {
                  backgroundColor: showTemperatureLine
                    ? theme.primary
                    : theme.light,
                },
              ]}
              onPress={() => setShowTemperatureLine((prev) => !prev)}
            >
              <Text
                style={[
                  styles.toggleText,
                  showTemperatureLine ? styles.toggleTextActive : null,
                ]}
              >
                Temperature
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.toggleButton,
                {
                  backgroundColor: showOccupancyLine
                    ? theme.primary
                    : theme.light,
                },
              ]}
              onPress={() => setShowOccupancyLine((prev) => !prev)}
            >
              <Text
                style={[
                  styles.toggleText,
                  showOccupancyLine ? styles.toggleTextActive : null,
                ]}
              >
                Occupancy
              </Text>
            </Pressable>
          </View>
          <View style={styles.toggleRow}>
            <Pressable
              style={[
                styles.toggleButton,
                showSoundLine ? styles.toggleButtonActive : null,
              ]}
              onPress={() => setShowSoundLine((prev) => !prev)}
            >
              <Text
                style={[
                  styles.toggleText,
                  showSoundLine ? styles.toggleTextActive : null,
                ]}
              >
                Sound
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.toggleButton,
                showHumidityLine ? styles.toggleButtonActive : null,
              ]}
              onPress={() => setShowHumidityLine((prev) => !prev)}
            >
              <Text
                style={[
                  styles.toggleText,
                  showHumidityLine ? styles.toggleTextActive : null,
                ]}
              >
                Humidity
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.toggleButton,
                showPressureLine ? styles.toggleButtonActive : null,
              ]}
              onPress={() => setShowPressureLine((prev) => !prev)}
            >
              <Text
                style={[
                  styles.toggleText,
                  showPressureLine ? styles.toggleTextActive : null,
                ]}
              >
                Pressure
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.toggleButton,
                showLightLine ? styles.toggleButtonActive : null,
              ]}
              onPress={() => setShowLightLine((prev) => !prev)}
            >
              <Text
                style={[
                  styles.toggleText,
                  showLightLine ? styles.toggleTextActive : null,
                ]}
              >
                Light
              </Text>
            </Pressable>
          </View>

          <View style={styles.csvRow}>
            <Pressable
              style={[styles.csvButton, { backgroundColor: theme.primary }]}
              onPress={() => {
                const csv = buildHistoricalCsv(
                  csvLabels,
                  showTemperatureLine ? temperatureSeries.values : [],
                  showOccupancyLine ? occupancySeries.values : [],
                );
                downloadCsv("historical-analytics.csv", csv);
              }}
            >
              <Text style={styles.csvButtonText}>Download CSV</Text>
            </Pressable>
            {Platform.OS !== "web" ? (
              <Text style={styles.csvHint}>CSV download available on web.</Text>
            ) : null}
          </View>

          {historicalLoading ? (
            <Text style={styles.emptyText}>Loading analytics...</Text>
          ) : historicalError ? (
            <Text style={styles.errorText}>{historicalError}</Text>
          ) : (
            <>
              <Text style={styles.chartTitle}>{chartTitle}</Text>
              <View style={styles.unitToggleRow}>
                <Pressable
                  style={[
                    styles.unitToggleButton,
                    temperatureUnit === "C"
                      ? styles.unitToggleButtonActive
                      : null,
                  ]}
                  onPress={() => setTemperatureUnit("C")}
                >
                  <Text
                    style={[
                      styles.unitToggleText,
                      temperatureUnit === "C"
                        ? styles.unitToggleTextActive
                        : null,
                    ]}
                  >
                    °C
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.unitToggleButton,
                    temperatureUnit === "F"
                      ? styles.unitToggleButtonActive
                      : null,
                  ]}
                  onPress={() => setTemperatureUnit("F")}
                >
                  <Text
                    style={[
                      styles.unitToggleText,
                      temperatureUnit === "F"
                        ? styles.unitToggleTextActive
                        : null,
                    ]}
                  >
                    °F
                  </Text>
                </Pressable>
              </View>
              <View style={styles.chartBody}>
                <Text style={styles.yAxisLabel}>{yAxisTitle}</Text>
                <View style={[styles.yAxisTicks, { height: chartHeight }]}>
                  {yAxisTicks.map((tick, index) => (
                    <Text key={`y-${index}`} style={styles.yAxisTickLabel}>
                      {tick}
                    </Text>
                  ))}
                </View>
                <View style={styles.chartContent}>
                  <View
                    style={styles.chartWrapper}
                    onLayout={(event: LayoutChangeEvent) => {
                      setChartWidth(event.nativeEvent.layout.width);
                    }}
                  >
                    <DualLineChart
                      width={chartWidth}
                      height={chartHeight}
                      minValue={chartRange?.min}
                      maxValue={chartRange?.max}
                      series={chartSeries}
                    />
                  </View>
                  <View style={styles.xAxisRow}>
                    {axisLabels.map((item) => (
                      <Text
                        key={`x-${item.index}`}
                        style={[
                          styles.xAxisLabel,
                          {
                            width: xAxisLabelWidth,
                            left: item.x - xAxisLabelWidth / 2,
                          },
                        ]}
                      >
                        {item.label}
                      </Text>
                    ))}
                  </View>
                  <Text style={styles.xAxisTitle}>Time</Text>
                </View>
              </View>
              <View style={styles.legendRow}>
                {legendItems.map((item) => (
                  <View key={item.id} style={styles.legendItem}>
                    <View
                      style={[
                        styles.legendSwatch,
                        { backgroundColor: item.color },
                      ]}
                    />
                    <Text style={styles.legendLabel}>{item.label}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.analyticsMetaRow}>
                <Text style={styles.analyticsMeta}>
                  Temp points: {temperatureSeries.values.length}
                </Text>
                <Text style={styles.analyticsMeta}>
                  Occupancy points: {occupancySeries.values.length}
                </Text>
              </View>
            </>
          )}
        </View>

        {domain === "zoo" && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Animal Type Settings</Text>
            <View style={styles.inputRow}>
              <Text style={styles.inputLabel}>Animal Name/Type</Text>
              <TextInput
                style={styles.inputField}
                value={animalNameInput}
                onChangeText={setAnimalNameInput}
                placeholder="Elephant"
              />
            </View>
            <View style={styles.inputRow}>
              <Text style={styles.inputLabel}>Min Safe Temperature (°C)</Text>
              <TextInput
                style={styles.inputField}
                value={animalMinTempInput}
                onChangeText={setAnimalMinTempInput}
                keyboardType="numeric"
                placeholder="18"
              />
            </View>
            <View style={styles.inputRow}>
              <Text style={styles.inputLabel}>Max Safe Temperature (°C)</Text>
              <TextInput
                style={styles.inputField}
                value={animalMaxTempInput}
                onChangeText={setAnimalMaxTempInput}
                keyboardType="numeric"
                placeholder="27"
              />
            </View>
            {animalTypeError ? (
              <Text style={styles.errorText}>{animalTypeError}</Text>
            ) : null}
            <Pressable
              style={[
                styles.saveButton,
                animalTypeSaving ? styles.saveButtonDisabled : null,
              ]}
              onPress={createAnimalType}
              disabled={animalTypeSaving}
            >
              <Text style={styles.saveButtonText}>
                {animalTypeSaving ? "Saving..." : "Create Animal Type"}
              </Text>
            </Pressable>

            {animalTypeLoading ? (
              <Text style={styles.emptyText}>Loading animal types...</Text>
            ) : animalTypes.length === 0 ? (
              <Text style={styles.emptyText}>
                No animal types configured yet.
              </Text>
            ) : (
              <View style={styles.alertBanner}>
                <Text style={styles.alertTitle}>Configured Animal Types</Text>
                {animalTypes.map((animal) => (
                  <Text key={String(animal.animalID)} style={styles.alertItem}>
                    {animal.animalID}
                    {animal.name}: {animal.minSafeTemperature}°C to{" "}
                    {animal.maxSafeTemperature}°C
                  </Text>
                ))}
              </View>
            )}
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Threshold Settings</Text>
          {thresholdBreaches.occupancy.length === 0 &&
          thresholdBreaches.temperature.length === 0 ? (
            <Text style={styles.emptyText}>
              No threshold alerts at the moment
            </Text>
          ) : (
            <View style={styles.alertBanner}>
              <Text style={styles.alertTitle}>Active Threshold Alerts</Text>
              {thresholdBreaches.occupancy.map((breach) => (
                <Text key={`occ-${breach.roomID}`} style={styles.alertItem}>
                  {breach.roomName}: {breach.occupancyPercent}% occupancy
                </Text>
              ))}
              {thresholdBreaches.temperature.map((breach) => (
                <Text key={`temp-${breach.roomID}`} style={styles.alertItem}>
                  {breach.roomName}: {breach.temperature}°C
                </Text>
              ))}
            </View>
          )}

          <View style={styles.inputRow}>
            <Text style={styles.inputLabel}>Occupancy %</Text>
            <TextInput
              style={styles.inputField}
              value={occupancyInput}
              onChangeText={setOccupancyInput}
              keyboardType="numeric"
              placeholder="85"
            />
          </View>
          <View style={styles.inputRow}>
            <Text style={styles.inputLabel}>Max Temperature (°C)</Text>
            <TextInput
              style={styles.inputField}
              value={temperatureInput}
              onChangeText={setTemperatureInput}
              keyboardType="numeric"
              placeholder="26"
            />
          </View>

          {thresholdError ? (
            <Text style={styles.errorText}>{thresholdError}</Text>
          ) : null}
          <Pressable
            style={[
              styles.saveButton,
              savingThresholds ? styles.saveButtonDisabled : null,
              { backgroundColor: theme.primary },
            ]}
            onPress={saveThresholds}
            disabled={savingThresholds}
          >
            <Text style={styles.saveButtonText}>
              {savingThresholds ? "Saving..." : "Save Thresholds"}
            </Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Telegram Notifications</Text>
          {telegramLoading ? (
            <Text style={styles.emptyText}>Loading telegram settings...</Text>
          ) : (
            <>
              <View style={styles.inputRow}>
                <Text style={styles.inputLabel}>Admin Chat ID</Text>
                <TextInput
                  style={styles.inputField}
                  value={telegramSettings.adminChatId}
                  onChangeText={(value) =>
                    setTelegramSettings((prev) => ({
                      ...prev,
                      adminChatId: value,
                    }))
                  }
                  placeholder="e.g. 123456789"
                />
              </View>
              <View style={styles.inputRow}>
                <Text style={styles.inputLabel}>Staff Chat ID</Text>
                <TextInput
                  style={styles.inputField}
                  value={telegramSettings.staffChatId}
                  onChangeText={(value) =>
                    setTelegramSettings((prev) => ({
                      ...prev,
                      staffChatId: value,
                    }))
                  }
                  placeholder="e.g. -1001234567890"
                />
              </View>
            </>
          )}

          {telegramError ? (
            <Text style={styles.errorText}>{telegramError}</Text>
          ) : null}
          <Pressable
            style={[
              styles.saveButton,
              telegramSaving ? styles.saveButtonDisabled : null,
            ]}
            onPress={saveTelegramSettings}
            disabled={telegramSaving}
          >
            <Text style={styles.saveButtonText}>
              {telegramSaving ? "Saving..." : "Save Telegram Settings"}
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.saveButton,
              telegramTesting ? styles.saveButtonDisabled : null,
            ]}
            onPress={testTelegramSettings}
            disabled={telegramTesting}
          >
            <Text style={styles.saveButtonText}>
              {telegramTesting ? "Sending..." : "Test Telegram"}
            </Text>
          </Pressable>

          <View style={[styles.inputRow, styles.adminMessageRow]}>
            <Text style={[styles.inputLabel, styles.adminMessageLabel]}>
              Admin Message
            </Text>
            <TextInput
              style={styles.inputField}
              value={adminMessage}
              onChangeText={setAdminMessage}
              placeholder="Type message to send..."
              multiline
            />
          </View>
          <View style={styles.toggleRow}>
            <Pressable
              style={[
                styles.toggleButton,
                adminRecipients.staff ? styles.toggleButtonActive : null,
              ]}
              onPress={() =>
                setAdminRecipients((prev) => ({
                  ...prev,
                  staff: !prev.staff,
                }))
              }
            >
              <Text
                style={[
                  styles.toggleText,
                  adminRecipients.staff ? styles.toggleTextActive : null,
                ]}
              >
                Staff
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.toggleButton,
                adminRecipients.admin ? styles.toggleButtonActive : null,
              ]}
              onPress={() =>
                setAdminRecipients((prev) => ({
                  ...prev,
                  admin: !prev.admin,
                }))
              }
            >
              <Text
                style={[
                  styles.toggleText,
                  adminRecipients.admin ? styles.toggleTextActive : null,
                ]}
              >
                Admin
              </Text>
            </Pressable>
          </View>
          {adminMessageError ? (
            <Text style={styles.errorText}>{adminMessageError}</Text>
          ) : null}
          <Pressable
            style={[
              styles.saveButton,
              adminMessageSending ? styles.saveButtonDisabled : null,
            ]}
            onPress={sendAdminMessage}
            disabled={adminMessageSending}
          >
            <Text style={styles.saveButtonText}>
              {adminMessageSending ? "Sending..." : "Send Message"}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  scrollView: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e0e0e0",
  },
  welcomeText: {
    fontSize: 20,
    flexWrap: "wrap",
    fontWeight: "bold",
    color: "#333",
  },
  roleText: {
    fontSize: 14,
    color: "#666",
    marginTop: 4,
  },
  branchText: {
    fontSize: 12,
    color: "#16a34a",
    marginTop: 2,
  },
  signOutButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#d32f2f",
    borderRadius: 6,
  },
  signOutText: {
    color: "#fff",
    fontWeight: "600",
  },
  statsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    padding: 16,
    gap: 12,
  },
  statCard: {
    flex: 1,
    minWidth: "45%",
    backgroundColor: "#fff",
    padding: 20,
    borderRadius: 12,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statValue: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#16a34a",
    marginBottom: 8,
  },
  statLabel: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
  },
  section: {
    backgroundColor: "#fff",
    margin: 16,
    padding: 16,
    borderRadius: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 16,
  },
  activityItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  activityText: {
    fontSize: 14,
    color: "#666",
  },
  activityName: {
    fontWeight: "600",
    color: "#333",
  },
  activityTime: {
    fontSize: 12,
    color: "#999",
    marginTop: 4,
  },
  visitorItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  visitorName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
  },
  visitorPhone: {
    fontSize: 14,
    color: "#666",
    marginTop: 4,
  },
  visitorRoom: {
    fontSize: 14,
    color: "#666",
    marginTop: 4,
  },
  visitorTime: {
    fontSize: 12,
    color: "#999",
    marginTop: 4,
  },
  emptyText: {
    fontSize: 14,
    color: "#999",
    fontStyle: "italic",
    textAlign: "center",
    padding: 20,
  },
  filterGroup: {
    marginBottom: 12,
  },
  filterLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#444",
    marginBottom: 6,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: "#dcfce7",
  },
  filterChipActive: {
    backgroundColor: "#bbf7d0",
  },
  filterChipText: {
    fontSize: 12,
    color: "black",
    fontWeight: "600",
  },
  filterChipTextActive: {
    color: "black",
  },
  toggleRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
  },
  toggleButtonActive: {
    backgroundColor: "#bbf7d0",
  },
  toggleText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748b",
  },
  toggleTextActive: {
    color: "white",
  },
  csvRow: {
    marginBottom: 12,
    gap: 8,
  },
  csvButton: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#dcfce7",
  },
  csvButtonText: {
    fontSize: 12,
    fontWeight: "600",
    color: "white",
  },
  csvHint: {
    fontSize: 11,
    color: "#94a3b8",
  },
  chartWrapper: {
    width: "100%",
  },
  chartTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#111827",
    marginBottom: 8,
  },
  unitToggleRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
  },
  unitToggleButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#f1f5f9",
  },
  unitToggleButtonActive: {
    backgroundColor: "#bbf7d0",
  },
  unitToggleText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748b",
  },
  unitToggleTextActive: {
    color: "#15803d",
  },
  chartBody: {
    flexDirection: "row",
    alignItems: "center",
  },
  chartContent: {
    flex: 1,
  },
  yAxisLabel: {
    fontSize: 10,
    color: "#94a3b8",
    marginRight: 4,
    width: 80,
    textAlign: "center",
    flexShrink: 0,
    transform: [{ rotate: "-90deg" }],
  },
  yAxisTicks: {
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginRight: 8,
  },
  yAxisTickLabel: {
    fontSize: 10,
    color: "#94a3b8",
  },
  xAxisRow: {
    position: "relative",
    height: 18,
    marginTop: 6,
  },
  xAxisLabel: {
    fontSize: 10,
    color: "#94a3b8",
    position: "absolute",
    textAlign: "center",
  },
  xAxisTitle: {
    fontSize: 11,
    color: "#94a3b8",
    textAlign: "center",
    marginTop: 4,
  },
  lineChart: {
    position: "relative",
    backgroundColor: "#f9fafb",
    borderRadius: 10,
    paddingVertical: 6,
    justifyContent: "center",
  },
  lineSegment: {
    position: "absolute",
    height: 2,
    left: 0,
    top: 0,
  },
  linePoint: {
    position: "absolute",
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  legendRow: {
    flexDirection: "row",
    gap: 16,
    marginTop: 12,
    alignItems: "center",
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendLabel: {
    fontSize: 12,
    color: "#666",
  },
  analyticsMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  analyticsMeta: {
    fontSize: 12,
    color: "#999",
    marginTop: 6,
  },
  alertBanner: {
    backgroundColor: "#fff3e0",
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#ffe0b2",
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#e65100",
    marginBottom: 6,
  },
  alertItem: {
    fontSize: 13,
    color: "#e65100",
    marginBottom: 4,
  },
  inputRow: {
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 14,
    color: "#666",
    marginBottom: 6,
  },
  adminMessageRow: {
    marginTop: 12,
  },
  adminMessageLabel: {
    fontWeight: "700",
  },
  inputField: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    padding: 12,
    backgroundColor: "#fff",
    fontSize: 16,
  },
  saveButton: {
    backgroundColor: "#16a34a",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 8,
  },
  saveButtonDisabled: {
    backgroundColor: "#86efac",
  },
  saveButtonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 16,
  },
  errorText: {
    color: "#d32f2f",
    fontSize: 16,
    marginBottom: 8,
    fontWeight: "bold",
  },
  sensorItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },

  sensorTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#333",
  },

  sensorSub: {
    fontSize: 12,
    color: "#666",
    marginTop: 4,
  },

  sensorRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  sensorRoom: {
    fontSize: 15,
    fontWeight: "600",
    color: "#333",
  },

  sensorStatus: {
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: "hidden",
  },

  statusOnline: {
    backgroundColor: "#dcfce7",
    color: "#15803d",
  },

  sensorMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },

  statusOffline: {
    backgroundColor: "#fee2e2",
    color: "#b91c1c",
  },

  sensorMeta: {
    fontSize: 12,
    color: "#666",
    marginTop: 4,
  },
});
