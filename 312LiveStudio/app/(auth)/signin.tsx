import { useAuth } from "@/contexts/AuthContext";
import { useRouter } from "expo-router";
import { DomainDropdown } from "@/components/DomainDropdown";
import React, { useState, useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useDomain } from "@/contexts/DomainContext";
import { SERVER_URL } from "@/data/config";
import AsyncStorage from "@react-native-async-storage/async-storage";

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { domain, setDomain, theme } = useDomain();
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { signIn } = useAuth();
  const router = useRouter();

  /** Handle domain selection from dropdown */
  const handleDomainChange = async (newDomain: typeof domain) => {
    setDomain(newDomain);
  };
  const handleSignIn = async () => {
    if (!email.trim() || !password.trim()) {
      setError("Please enter both email and password");
      return;
    }

    setError("");
    setIsLoading(true);

    try {
      const result = await signIn(email.trim(), password);

      if (result.success) {
        const lastDomain = await AsyncStorage.getItem("lastDomain");
        console.log("lastDomain", lastDomain);
        console.log("domain", domain);

/*         if (lastDomain && lastDomain !== domain) {
          try {
             const response = await fetch(`${SERVER_URL}/clear-database`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ domain }),
            }); 

            const data = await response.json();

            if (!data.success) {
              console.warn("Failed to clear domain data:", data.message);
            }
          } catch (err) {
            console.error("Error clearing domain data:", err);
          }
        } */

        // Save domain for next login
        await AsyncStorage.setItem("lastDomain", domain);

        router.replace("/");
      } else {
        setError(result.error || "Invalid credentials");
      }
    } catch (err) {
      setError("An error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: theme.primary }]}>
          Smart {domain.charAt(0).toUpperCase() + domain.slice(1)}
        </Text>
        <Text style={styles.subtitle}>Sign in to continue</Text>
        <View style={styles.form}>
          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="#999"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            editable={!isLoading}
          />

          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="#999"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="password"
            editable={!isLoading}
          />

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          <Pressable
            style={[
              styles.button,
              { backgroundColor: theme.primary },
              isLoading && styles.buttonDisabled,
            ]}
            onPress={handleSignIn}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Sign In</Text>
            )}
          </Pressable>
        </View>
        {""}

        <Text>Select Domain</Text>

        <DomainDropdown value={domain} onChange={handleDomainChange} />

        <View style={styles.info}>
          <Text>**** DEMO PURPOSES ONLY ****</Text>
          <View></View>
          <Text style={styles.infoText}>Admin: admin.*@lancs.uk</Text>
          <Text style={styles.infoText}>Reception: staff.abdulla@lancs.uk</Text>
          <Text style={styles.infoText}>Monitor: staff.ali@lancs.uk</Text>
          <Text style={styles.infoText}>Password: passwords123</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  content: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 8,
    color: "#16a34a",
  },
  subtitle: {
    fontSize: 16,
    textAlign: "center",
    color: "#666",
    marginBottom: 32,
  },
  form: {
    width: "100%",
  },
  input: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    padding: 16,
    fontSize: 16,
    marginBottom: 16,
    backgroundColor: "#f9f9f9",
  },
  button: {
    backgroundColor: "#16a34a",
    borderRadius: 8,
    padding: 16,
    alignItems: "center",
    marginTop: 8,
  },

  pickerWrapper: {
    marginBottom: 20,
  },

  pickerLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#555",
    marginBottom: 6,
    letterSpacing: 0.3,
  },

  pickerContainer: {
    borderWidth: 1.5,
    borderColor: "#e5e7eb",
    borderRadius: 12,
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    justifyContent: "center",
    overflow: "hidden", // 🔥 important to clip Android square edges
  },

  bupicker: {
    height: 50,
    width: "100%",
    backgroundColor: "transparent", // removes grey box feel
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  errorText: {
    color: "#d32f2f",
    fontSize: 14,
    marginBottom: 8,
    textAlign: "center",
  },
  info: {
    marginTop: 32,
    padding: 16,
    backgroundColor: "#f5f5f5",
    borderRadius: 8,
  },
  infoText: {
    fontSize: 12,
    color: "#666",
    marginBottom: 4,
  },
});
