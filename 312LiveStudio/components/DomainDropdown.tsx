import React, { useState, useEffect } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SERVER_URL } from "@/data/config";

type Domain = "hospital" | "zoo" | "university";

interface Props {
  value: Domain;
  onChange: (value: Domain) => void;
}

export function DomainDropdown({ value, onChange }: Props) {
  const [visible, setVisible] = useState(false);
  const options: Domain[] = ["hospital", "zoo", "university"];

  return (
    <>
      {/* Main Button */}
      <Pressable style={dropdownStyles.button} onPress={() => setVisible(true)}>
        <Text style={dropdownStyles.buttonText}>
          {value.charAt(0).toUpperCase() + value.slice(1)}
        </Text>
      </Pressable>

      {/* Modal */}
      <Modal visible={visible} transparent animationType="fade">
        <Pressable
          style={dropdownStyles.overlay}
          onPress={() => setVisible(false)}
        >
          <View style={dropdownStyles.menu}>
            {options.map((option) => (
              <Pressable
                key={option}
                style={dropdownStyles.option}
                onPress={() => {
                  onChange(option);
                  setVisible(false);
                }}
              >
                <Text style={dropdownStyles.optionText}>
                  {option.charAt(0).toUpperCase() + option.slice(1)}
                </Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const dropdownStyles = StyleSheet.create({
  button: {
    borderWidth: 1.5,
    borderColor: "#e5e7eb",
    borderRadius: 12,
    padding: 16,
    backgroundColor: "#fff",
    marginBottom: 16,
  },
  buttonText: {
    fontSize: 16,
    color: "#111",
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    padding: 24,
  },
  menu: {
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingVertical: 8,
  },
  option: {
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  optionText: {
    fontSize: 16,
    color: "#333",
  },
});
