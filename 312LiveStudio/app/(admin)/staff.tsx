import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  Modal,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { USERS } from '@/data/users';
import { User } from '@/types/user';

export default function StaffManagement() {
  const [staff, setStaff] = useState<User[]>(
    USERS.filter((u) => u.role === 'staff')
  );
  const [modalVisible, setModalVisible] = useState(false);
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffName, setNewStaffName] = useState('');

  const handleAddStaff = () => {
    if (!newStaffEmail.trim() || !newStaffName.trim()) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    if (!newStaffEmail.toLowerCase().startsWith('staff.')) {
      Alert.alert('Error', 'Staff email must start with "staff."');
      return;
    }

    if (staff.some((s: User) => s.email.toLowerCase() === newStaffEmail.toLowerCase())) {
      Alert.alert('Error', 'Staff member with this email already exists');
      return;
    }

    const newStaff: User = {
      id: `staff-${Date.now()}`,
      email: newStaffEmail.trim(),
      password: 'passwords123',
      role: 'staff',
      name: newStaffName.trim(),
    };

    setStaff([...staff, newStaff]);
    setNewStaffEmail('');
    setNewStaffName('');
    setModalVisible(false);
    Alert.alert('Success', 'Staff member added successfully');
  };

  const handleRemoveStaff = (staffId: string, staffName: string) => {
    Alert.alert(
      'Remove Staff',
      `Are you sure you want to remove ${staffName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            setStaff(staff.filter((s: User) => s.id !== staffId));
            Alert.alert('Success', 'Staff member removed');
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView}>
        <View style={styles.header}>
          <Text style={styles.title}>Staff Management</Text>
          <Pressable
            style={styles.addButton}
            onPress={() => setModalVisible(true)}
          >
            <Ionicons name="add" size={24} color="#fff" />
            <Text style={styles.addButtonText}>Add Staff</Text>
          </Pressable>
        </View>

        <View style={styles.staffList}>
          {staff.length > 0 ? (
            staff.map((member: User) => (
              <View key={member.id} style={styles.staffCard}>
                <View style={styles.staffInfo}>
                  <Text style={styles.staffName}>{member.name || member.email}</Text>
                  <Text style={styles.staffEmail}>{member.email}</Text>
                </View>
                <Pressable
                  style={styles.removeButton}
                  onPress={() => handleRemoveStaff(member.id, member.name || member.email)}
                >
                  <Ionicons name="trash-outline" size={20} color="#d32f2f" />
                </Pressable>
              </View>
            ))
          ) : (
            <Text style={styles.emptyText}>No staff members</Text>
          )}
        </View>
      </ScrollView>

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add New Staff</Text>

            <TextInput
              style={styles.input}
              placeholder="Staff Name"
              value={newStaffName}
              onChangeText={setNewStaffName}
            />

            <TextInput
              style={styles.input}
              placeholder="Email (staff.*@lancs.uk)"
              value={newStaffEmail}
              onChangeText={setNewStaffEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />

            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => {
                  setModalVisible(false);
                  setNewStaffEmail('');
                  setNewStaffName('');
                }}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.modalButton, styles.addButton]}
                onPress={handleAddStaff}
              >
                <Text style={styles.addButtonText}>Add</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollView: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2069f1',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 8,
  },
  addButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  staffList: {
    padding: 16,
  },
  staffCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  staffInfo: {
    flex: 1,
  },
  staffName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  staffEmail: {
    fontSize: 14,
    color: '#666',
  },
  removeButton: {
    padding: 8,
  },
  emptyText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    padding: 40,
    fontStyle: 'italic',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    width: '90%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 20,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 16,
    backgroundColor: '#f9f9f9',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 8,
  },
  modalButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  cancelButton: {
    backgroundColor: '#f5f5f5',
  },
  cancelButtonText: {
    color: '#666',
    fontWeight: '600',
  },
});
