import { useBranch } from "@/contexts/BranchContext";
import { useWorkingHours } from "@/contexts/WorkingHoursContext";
import HelpModal from "@/components/HelpModal";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function StaffWorkingHours() {
  const { todayWorkingHours, isLoading, refreshWorkingHours } = useWorkingHours();
  const { activeBranch } = useBranch();
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    refreshWorkingHours();
    const interval = setInterval(() => {
      refreshWorkingHours();
    }, 10000);

    return () => clearInterval(interval);
  }, [activeBranch, refreshWorkingHours]);

  //format today's date
  const today = new Date();
  const formattedDate = today.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  //format difficulty display: n:Low, n:Medium, n:High
  const formatDifficultyBreakdown = (low: number, medium: number, high: number) => {
    const lowMinutes = Math.round(low || 0);
    const mediumMinutes = Math.round(medium || 0);
    const highMinutes = Math.round(high || 0);
    const parts = [];
    if (lowMinutes > 0) parts.push(`${lowMinutes}:Low`);
    if (mediumMinutes > 0) parts.push(`${mediumMinutes}:Medium`);
    if (highMinutes > 0) parts.push(`${highMinutes}:High`);
    return parts.length > 0 ? parts.join(", ") : "No data";
  };

  const complexityOfWork = (low: number, medium: number, high: number) => {
    const lowMinutes = low || 0;
    const mediumMinutes = medium || 0;
    const highMinutes = high || 0;
    const total = lowMinutes + mediumMinutes + highMinutes;
    if (total === 0) return "Low";
    const complexity = (lowMinutes * 0.5 + mediumMinutes * 1 + highMinutes * 1.5) / total;
    if (complexity < 0.75) return "Low";
    if (complexity < 1.25) return "Medium";
    return "High";
  }

  const generateCSV = () => {
    const headers = ["Staff Name", "Total Working Hours", "Easy Working Hours", "Medium Working Hours", "Hard Working Hours", "Complexity"];
    const rows = todayWorkingHours.map((staff) => [
      staff.staffName,
      staff.totalHours.toFixed(2),
      (staff.lowCount / 60).toFixed(2), // Convert minutes to hours
      (staff.mediumCount / 60).toFixed(2),
      (staff.highCount / 60).toFixed(2),
      complexityOfWork(staff.lowCount, staff.mediumCount, staff.highCount),
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((row) => row.join(",")),
    ].join("\n");

    const today = new Date();
    const dateStr = today.toISOString().split("T")[0]; // YYYY-MM-DD format
    const filename = `staff_working_hours_data_${dateStr}.csv`;

    // For web platform
    if (typeof document !== "undefined") {
      const blob = new Blob([csvContent], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
    } else {
      // For native platforms - show alert
      alert("CSV download is only available on web platform");
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <HelpModal
        visible={showHelp}
        onClose={() => setShowHelp(false)}
        title="Staff Work Monitoring"
        lines={[
          "This page displays staff working hours for today.",
          "Hours worked: Total time from check-in to check-out for each visitor they treated",
          "Difficulty breakdown: Number of appointments at each difficulty level",
          "Complexity is a measure of the overall challenge of the work done today by a staff member",
          "It is computed by weighting the hours in each difficulty level and dividing them by the total number of hours.",
        ]}
      />

      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Staff Work Monitoring</Text>
          <Text style={styles.branch}>{activeBranch}</Text>
        </View>
        <View style={styles.headerButtons}>
          <Pressable onPress={generateCSV} style={styles.downloadButton}>
            <Ionicons name="download" size={24} color="#fff" />
          </Pressable>
          <Pressable onPress={() => setShowHelp(true)} style={styles.helpButton}>
            <Ionicons name="help-circle" size={24} color="#007AFF" />
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={refreshWorkingHours}
          />
        }
      >
        {/* Today's Date Section */}
        <View style={styles.dateSection}>
          <Text style={styles.dateText}>Date: {formattedDate}</Text>
        </View>

        {/* Working Hours List */}
        <View style={styles.contentSection}>
          {todayWorkingHours.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="person-outline" size={48} color="#999" />
              <Text style={styles.emptyText}>
                No working hours logged today
              </Text>
            </View>
          ) : (
            todayWorkingHours.map((staff) => (
              <View key={staff.staffID} style={styles.staffCard}>
                <View style={styles.staffHeader}>
                  <View style={styles.staffNameContainer}>
                    <Text style={styles.staffName}>{staff.staffName}</Text>
                    {staff.inProgress && (
                      <View style={styles.liveIndicator}>
                        <View style={styles.liveDot} />
                        <Text style={styles.liveText}>LIVE</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.hoursWorked, staff.inProgress && styles.hoursWorkedLive]}>
                    {staff.totalHours.toFixed(2)} hrs
                  </Text>
                </View>

                <View style={styles.difficultyContainer}>
                  <Text style={styles.difficultyLabel}>Minutes:</Text>
                  <Text style={styles.difficultyValue}>
                    {formatDifficultyBreakdown(
                      staff.lowCount,
                      staff.mediumCount,
                      staff.highCount
                    )}
                  </Text>
                  <Text style={styles.difficultyLabel}>Complexity of Working Hours: </Text>
                  <Text style={styles.difficultyValue}>
                  {complexityOfWork(
                      staff.lowCount,
                      staff.mediumCount,
                      staff.highCount
                    )}
                  </Text>
                </View>
              </View>
            ))
          )}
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
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e0e0e0",
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#333",
  },
  branch: {
    fontSize: 16,
    color: "#666",
    marginTop: 2,
  },
  headerButtons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  downloadButton: {
    backgroundColor: "#4CAF50",
    padding: 10,
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
  },
  helpButton: {
    padding: 8,
  },
  scrollView: {
    flex: 1,
  },
  dateSection: {
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: "#e3f2fd",
    marginBottom: 10,
  },
  dateText: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1976d2",
  },
  contentSection: {
    paddingHorizontal: 15,
    paddingBottom: 20,
  },
  staffCard: {
    backgroundColor: "#fff",
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: "#007AFF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  staffHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  staffNameContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  staffName: {
    fontSize: 20,
    fontWeight: "600",
    color: "#333",
  },
  liveIndicator: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ff4444",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    gap: 4,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#fff",
  },
  liveText: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#fff",
  },
  hoursWorked: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#007AFF",
  },
  hoursWorkedLive: {
    color: "#ff4444",
  },
  difficultyContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  difficultyLabel: {
    fontSize: 16,
    fontWeight: "500",
    color: "#666",
    marginRight: 8,
  },
  difficultyValue: {
    fontSize: 16,
    color: "#333",
    flex: 1,
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 16,
    color: "#999",
    marginTop: 12,
  },
});