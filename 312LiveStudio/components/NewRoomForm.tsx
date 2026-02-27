import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import React from 'react'

export default function NewRoomForm() {
  return (
<View style={styles.formCard}>
                <Text style={styles.sectionTitle}>Add New Cage</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Cage Name (e.g., Tiger Cage)"
                  value={roomName}
                  onChangeText={setRoomName}
                />

                <Text style={styles.inputLabel}>Animal Type</Text>
                <Pressable style={styles.dropdown} onPress={() => setShowAnimalOptions((prev) => !prev)}>
                  <Text style={styles.dropdownText}>{animalType?.name || 'Select an animal'}</Text>
                  <Text style={styles.dropdownArrow}>?</Text>
                </Pressable>
                {showAnimalOptions ? (
                  <View style={styles.dropdownList}>
                    {animalTypes.map((option) => (
                      <Pressable
                        key={option.id}
                        style={styles.dropdownItem}
                        onPress={() => {
                          setAnimalType(option);
                          setShowAnimalOptions(false);
                        }}
                      >
                        <Text style={styles.dropdownItemText}>{option.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                <TextInput
                  style={styles.input}
                  placeholder="Animal Quantity"
                  value={animalCount}
                  onChangeText={setAnimalCount}
                  keyboardType="numeric"
                />
                <TextInput
                  style={styles.input}
                  placeholder="Max Capacity"
                  value={maxCapacity}
                  onChangeText={setMaxCapacity}
                  keyboardType="numeric"
                />

                <Pressable style={[styles.actionButton, styles.primaryButton]} onPress={handleAddRoom}>
                  <Text style={styles.actionButtonText}>Save Cage</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
  )
}

const styles = StyleSheet.create({
      formCard: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    padding: 14,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: '#fff',
    marginBottom: 10,
    fontSize: 14,
  },
  inputLabel: {
    fontSize: 12,
    color: '#4b5563',
    fontWeight: '600',
    marginBottom: 6,
  },
  dropdown: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: '#fff',
    marginBottom: 10,
  },
  dropdownText: {
    fontSize: 14,
    color: '#111827',
  },
  dropdownArrow: {
    fontSize: 12,
    color: '#6b7280',
  },
  dropdownList: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    backgroundColor: '#fff',
    marginBottom: 10,
    overflow: 'hidden',
  },
  dropdownItem: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  dropdownItemText: {
    fontSize: 14,
    color: '#111827',
  },
})