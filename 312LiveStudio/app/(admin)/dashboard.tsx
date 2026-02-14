import { useAuth } from "@/contexts/AuthContext";
import { useBranch } from "@/contexts/BranchContext";
import { useRooms } from "@/contexts/RoomContext";
import { useVisitors } from "@/contexts/VisitorContext";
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

const SERVER_URL =
  Platform.OS === "web" ? "http://localhost:3000" : "http://172.20.10.2:3000";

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
type TemperatureReading = {
  temperature: number;
  createdAt: string | null;
  logID: number;
};
type TemperatureRoomHistory = {
  roomID: number;
  roomName: string;
  readings: TemperatureReading[];
};
type OccupancyDailyRow = {
  day: string;
  roomID: number | null;
  roomName: string | null;
  visits: number;
};

type LineSeries = {
  id: string;
  label: string;
  color: string;
  values: number[];
  visible: boolean;
};

function computePoints(
  values: number[],
  width: number,
  height: number,
  minValue: number,
  maxValue: number,
) {
  const padding = 10;
  if (values.length === 0) return [];
  const range = maxValue - minValue || 1;
  return values.map((value, index) => {
    const x =
      values.length === 1
        ? width / 2
        : padding + (index / (values.length - 1)) * (width - padding * 2);
    const y =
      height - padding - ((value - minValue) / range) * (height - padding * 2);
    return { x, y };
  });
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
                  transform: [
                    { translateX: prev.x },
                    { translateY: prev.y },
                    { rotateZ: angle },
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
        return points.map((point, index) => (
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
        ));
      })}
    </View>
  );
}

function formatDateTimeLabel(iso: string | null, fallback: string) {
  if (!iso) return fallback;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return fallback;
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${month}-${day} ${hours}:${minutes}`;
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
  const [occupancyTrends, setOccupancyTrends] = useState<{
    dailyRoomCounts: OccupancyDailyRow[];
  }>({ dailyRoomCounts: [] });
  const [temperatureHistory, setTemperatureHistory] = useState<
    TemperatureRoomHistory[]
  >([]);
  const [selectedBranch, setSelectedBranch] = useState(activeBranch);
  const [selectedRoomId, setSelectedRoomId] = useState<"all" | string>("all");
  const [timeRange, setTimeRange] = useState<"1d" | "7d" | "14d" | "1m">("14d");
  const [showTemperatureLine, setShowTemperatureLine] = useState(true);
  const [showOccupancyLine, setShowOccupancyLine] = useState(true);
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

  const timeRangeConfig = useMemo(
    () => ({
      "1d": { days: 1, tempLimit: 24 },
      "7d": { days: 7, tempLimit: 60 },
      "14d": { days: 14, tempLimit: 120 },
      "1m": { days: 30, tempLimit: 200 },
    }),
    [],
  );
  const parsedOccupancyDays = timeRangeConfig[timeRange].days;
  const parsedTemperatureLimit = timeRangeConfig[timeRange].tempLimit;

  const roomOptions = useMemo(() => {
    const base = [{ id: "all", name: "All rooms" }];
    const mapped = rooms.map((room) => ({
      id: String(room.id),
      name: room.name,
    }));
    return base.concat(mapped);
  }, [rooms]);

  const occupancySeries = useMemo(() => {
    const dayMap: Record<string, number> = {};
    const rows = occupancyTrends.dailyRoomCounts || [];
    rows.forEach((row) => {
      if (selectedRoomId !== "all" && String(row.roomID) !== selectedRoomId) {
        return;
      }
      dayMap[row.day] = (dayMap[row.day] || 0) + row.visits;
    });
    const days = Object.keys(dayMap).sort();
    const lastDays = days.slice(-parsedOccupancyDays);
    return {
      labels: lastDays.map((day) => `${day.slice(5)} 00:00`),
      values: lastDays.map((day) => dayMap[day]),
    };
  }, [occupancyTrends.dailyRoomCounts, selectedRoomId, parsedOccupancyDays]);

  const temperatureSeries = useMemo(() => {
    if (temperatureHistory.length === 0) {
      return { labels: [], values: [] };
    }
    if (selectedRoomId !== "all") {
      const room = temperatureHistory.find(
        (item) => String(item.roomID) === selectedRoomId,
      );
      if (!room) return { labels: [], values: [] };
      const readings = [...room.readings].sort((a, b) => a.logID - b.logID);
      const sliced = readings.slice(-parsedTemperatureLimit);
      return {
        labels: sliced.map((reading, index) =>
          formatDateTimeLabel(reading.createdAt, `#${index + 1}`),
        ),
        values: sliced.map((reading) => reading.temperature),
      };
    }

    const dayBuckets: Record<string, { total: number; count: number }> = {};
    temperatureHistory.forEach((room) => {
      room.readings.forEach((reading) => {
        const dayKey = reading.createdAt
          ? reading.createdAt.slice(0, 10)
          : `log-${reading.logID}`;
        if (!dayBuckets[dayKey]) {
          dayBuckets[dayKey] = { total: 0, count: 0 };
        }
        dayBuckets[dayKey].total += reading.temperature;
        dayBuckets[dayKey].count += 1;
      });
    });
    const days = Object.keys(dayBuckets).sort();
    const lastDays = days.slice(-parsedTemperatureLimit);
    return {
      labels: lastDays.map((day, index) =>
        day.includes("-")
          ? `${day.slice(5)} 00:00`
          : formatDateTimeLabel(null, `#${index + 1}`),
      ),
      values: lastDays.map(
        (day) => dayBuckets[day].total / dayBuckets[day].count,
      ),
    };
  }, [temperatureHistory, selectedRoomId, parsedTemperatureLimit]);

  const axisLabels = useMemo(() => {
    const baseLabels =
      showTemperatureLine && temperatureSeries.labels.length > 0
        ? temperatureSeries.labels
        : occupancySeries.labels;
    return pickAxisLabels(baseLabels);
  }, [showTemperatureLine, temperatureSeries.labels, occupancySeries.labels]);

  const chartHeight = 220;
  const convertTemperature = (value: number) =>
    temperatureUnit === "F" ? value * 1.8 + 32 : value;
  const chartSeries = useMemo(
    () => [
      {
        id: "temperature",
        label: "Temperature",
        color: "#ef4444",
        values: temperatureSeries.values.map(convertTemperature),
        visible: showTemperatureLine,
      },
      {
        id: "occupancy",
        label: "Occupancy",
        color: "#2069f1",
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
    ],
  );

  const chartRange = useMemo(() => {
    const visible = chartSeries.filter(
      (item) => item.visible && item.values.length > 0,
    );
    if (visible.length === 0) return null;
    const allValues = visible.flatMap((item) => item.values);
    let min = Math.min(...allValues);
    let max = Math.max(...allValues);
    if (min === max) {
      min -= 1;
      max += 1;
    }
    return { min, max };
  }, [chartSeries]);

  const yAxisTitle = useMemo(() => {
    if (showTemperatureLine && showOccupancyLine) {
      return `Value (°${temperatureUnit} / visits)`;
    }
    if (showTemperatureLine) {
      return `Temperature (°${temperatureUnit})`;
    }
    return "Visits";
  }, [showTemperatureLine, showOccupancyLine, temperatureUnit]);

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

  const timeRangeDescriptor = useMemo(() => {
    switch (timeRange) {
      case "1d":
        return "per day";
      case "7d":
        return "per week";
      case "14d":
        return "per 14 days";
      case "1m":
        return "per month";
      default:
        return "";
    }
  }, [timeRange]);

  const chartTitle = useMemo(() => {
    if (showTemperatureLine && showOccupancyLine) {
      return `Occupancy & Temperature Trends (${timeRangeDescriptor})`;
    }
    if (showTemperatureLine) {
      return `Temperature Trends (${timeRangeDescriptor})`;
    }
    return `Occupancy Trends (${timeRangeDescriptor})`;
  }, [showTemperatureLine, showOccupancyLine, timeRangeDescriptor]);

  const csvLabels = useMemo(() => {
    const baseLabels =
      temperatureSeries.labels.length >= occupancySeries.labels.length
        ? temperatureSeries.labels
        : occupancySeries.labels;
    return baseLabels;
  }, [temperatureSeries.labels, occupancySeries.labels]);

  useEffect(() => {
    const loadHistoricalAnalytics = async () => {
      setHistoricalLoading(true);
      setHistoricalError(null);
      try {
        const [occupancyRes, temperatureRes] = await Promise.all([
          fetch(
            `${SERVER_URL}/api/analytics/occupancy-trends?days=${parsedOccupancyDays}`,
          ),
          fetch(
            `${SERVER_URL}/api/temperature/history?branchName=${encodeURIComponent(
              selectedBranch,
            )}&limit=${parsedTemperatureLimit}`,
          ),
        ]);
        const occupancyData = await occupancyRes.json();
        const temperatureData = await temperatureRes.json();
        setOccupancyTrends({
          dailyRoomCounts: occupancyData.dailyRoomCounts || [],
        });
        setTemperatureHistory(temperatureData.rooms || []);
      } catch (error) {
        console.error("Error loading historical analytics:", error);
        setHistoricalError("Failed to load historical analytics.");
      } finally {
        setHistoricalLoading(false);
      }
    };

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

    loadHistoricalAnalytics();
    loadThresholds();
  }, [
    selectedBranch,
    parsedOccupancyDays,
    parsedTemperatureLimit,
    activeVisitors.length,
  ]);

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
                  ? `Room Sensor – ${sensor.roomID}`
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
            <Text style={styles.branchText}>{activeBranch}</Text>
          </View>
          <Pressable onPress={signOut} style={styles.signOutButton}>
            <Text style={styles.signOutText}>Sign Out</Text>
          </Pressable>
        </View>

        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{getActiveVisitors().length}</Text>
            <Text style={styles.statLabel}>Active Visitors</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statValue}>{activeRooms}</Text>
            <Text style={styles.statLabel}>Occupied Rooms</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statValue}>{totalStaff}</Text>
            <Text style={styles.statLabel}>Staff Members</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statValue}>{visitorLogs.length}</Text>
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
                          ? `Room Sensor – ${sensor.roomID}`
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
                  checked {log.checkOutTime ? "out of" : "in to"} Room{" "}
                  {log.roomId}
                </Text>
                <Text style={styles.activityTime}>
                  {log.checkInTime.toLocaleString()}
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
                <Text style={styles.visitorName}>{visitor.visitorName}</Text>
                <Text style={styles.visitorPhone}>{visitor.phoneNumber}</Text>
                <Text style={styles.visitorRoom}>Room {visitor.roomId}</Text>
                <Text style={styles.visitorTime}>
                  Since {visitor.checkInTime.toLocaleTimeString()}
                </Text>
              </View>
            ))
          ) : (
            <Text style={styles.emptyText}>No active visitors</Text>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Historical Analytics</Text>
          <View style={styles.filterGroup}>
            <Text style={styles.filterLabel}>Branch</Text>
            <View style={styles.chipRow}>
              {branches.map((branch) => (
                <Pressable
                  key={branch}
                  style={[
                    styles.filterChip,
                    selectedBranch === branch ? styles.filterChipActive : null,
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
            <Text style={styles.filterLabel}>Room</Text>
            <View style={styles.chipRow}>
              {roomOptions.map((room) => (
                <Pressable
                  key={room.id}
                  style={[
                    styles.filterChip,
                    selectedRoomId === room.id ? styles.filterChipActive : null,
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
            <View style={styles.chipRow}>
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
                    timeRange === range.id ? styles.filterChipActive : null,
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
                showTemperatureLine ? styles.toggleButtonActive : null,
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
                showOccupancyLine ? styles.toggleButtonActive : null,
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

          <View style={styles.csvRow}>
            <Pressable
              style={styles.csvButton}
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
                      <Text key={`x-${item.index}`} style={styles.xAxisLabel}>
                        {item.label}
                      </Text>
                    ))}
                  </View>
                  <Text style={styles.xAxisTitle}>Time</Text>
                </View>
              </View>
              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendSwatch,
                      { backgroundColor: "#ef4444" },
                    ]}
                  />
                  <Text style={styles.legendLabel}>
                    Temperature (°{temperatureUnit})
                  </Text>
                </View>
                <View style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendSwatch,
                      { backgroundColor: "#2069f1" },
                    ]}
                  />
                  <Text style={styles.legendLabel}>Occupancy (visits)</Text>
                </View>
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
            ]}
            onPress={saveThresholds}
            disabled={savingThresholds}
          >
            <Text style={styles.saveButtonText}>
              {savingThresholds ? "Saving..." : "Save Thresholds"}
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
    color: "#2069f1",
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
    color: "#2069f1",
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
    backgroundColor: "#eef2ff",
  },
  filterChipActive: {
    backgroundColor: "#c7d2fe",
  },
  filterChipText: {
    fontSize: 12,
    color: "#1d4ed8",
    fontWeight: "600",
  },
  filterChipTextActive: {
    color: "#1e40af",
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
    backgroundColor: "#dbeafe",
  },
  toggleText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748b",
  },
  toggleTextActive: {
    color: "#1d4ed8",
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
    backgroundColor: "#e0f2fe",
  },
  csvButtonText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0369a1",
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
    backgroundColor: "#dbeafe",
  },
  unitToggleText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748b",
  },
  unitToggleTextActive: {
    color: "#1d4ed8",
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
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  xAxisLabel: {
    fontSize: 10,
    color: "#94a3b8",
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
  inputField: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    padding: 12,
    backgroundColor: "#fff",
    fontSize: 16,
  },
  saveButton: {
    backgroundColor: "#2069f1",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 8,
  },
  saveButtonDisabled: {
    backgroundColor: "#8aaefb",
  },
  saveButtonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 16,
  },
  errorText: {
    color: "#d32f2f",
    fontSize: 12,
    marginBottom: 8,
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
