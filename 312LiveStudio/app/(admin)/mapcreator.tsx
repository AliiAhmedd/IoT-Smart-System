import GridMap from '@/components/GridMap';
import { useRooms } from '@/contexts/RoomContext';
import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/* const SERVER_URL =
  Platform.OS === "web"
    ? "http://localhost:3000"
    : "http://192.168.0.42:3000"; // machine IP */
    const SERVER_URL = "http://127.0.0.1:3000";
export default function MapCreator() {
  const { rooms, addRoom, removeRoom, updateRoomCapacity } = useRooms();
  const [rows, setRows] = useState('');
  const [cols, setCols] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [roomName, setRoomName] = useState('');
  const [maxCapacity, setMaxCapacity] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [saved,setSaved] = useState<Set<number>>(new Set());
  
  type Room = {
    name: String;
    maxCapacity: number;
    cells:number[]
  }
  type MapLayout ={
    rows:number;
    columns:number;
    rooms:Room[]; // arr of rooms
  }

  const handleCellPress = useCallback((index:number)=>{
    console.log("Saved Cells:", Array.from(saved));
    console.log("Cell pressed:", index);
    setSelected((prev) => {
      const next = new Set(prev);
      if(saved.has(index)) {
        console.log("Cell is saved, cannot select:", index);
        return next; 
      }
      if(next.has(index) ) next.delete(index); // deselect
      else next.add(index);
      console.log("Selected cells:", Array.from(next));
      //next(index).style.backgroundColor = "#2069f1";
      return next;
      
    });
  },[saved]);
    const saveRoom = ()=>{
    console.log("Saving Room");
    console.log("Room Name:", roomName);
    console.log("Max Occupancy:", maxCapacity);
    console.log("Selected Cells:", Array.from(selected));
    setSaved(prev => new Set([...prev, ...selected]));
    
    // clear form.
    setRoomName("");
    setMaxCapacity("");
    setSelected(new Set());
    setShowAddForm(false);
    
  }
  const clearSelection = () => {
    setSelected(new Set());
  };

  const handleAddRoom = async () => {
    if (!roomName.trim()) {
      Alert.alert('Error', 'Please enter a room name');
      return;
    }

    const capacity = parseInt(maxCapacity);
    if (isNaN(capacity) || capacity < 1) {
      Alert.alert('Error', 'Please enter a valid capacity (minimum 1)');
      return;
    }

    // Check if room name already exists
    if (rooms.some((r) => r.name.toLowerCase() === roomName.trim().toLowerCase())) {
      Alert.alert('Error', 'A room with this name already exists');
      return;
    }

    try {
      await addRoom(roomName.trim(), capacity, Array.from(selected));
      setSaved(prev => new Set([...prev, ...selected]));
      Alert.alert('Success', 'Room added successfully');
      setRoomName('');
      setMaxCapacity('');
      setShowAddForm(false);
    } catch (error) {
      Alert.alert('Error', 'Failed to add room');
    }
  };

  const handleRemoveRoom = (roomId: string, roomName: string) => {
    console.log("Removing Room:", roomId, roomName);

    Alert.alert(
      'Remove Room',
      `Are you sure you want to remove ${roomName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await removeRoom(roomId);
              Alert.alert('Success', 'Room removed successfully');
            } catch (error) {
              Alert.alert('Error', 'Failed to remove room');
              console.log("Error Removing Room: ",error);
            }
          },
        },
      ]
    );
  };

  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [editCapacity, setEditCapacity] = useState('');

  const handleUpdateCapacity = (roomId: string, currentCapacity: number) => {
    setEditingRoomId(roomId);
    setEditCapacity(currentCapacity.toString());
  };
  const showInstructions= () =>{
    Alert.alert(`1. Select the map size \n 2. Select squares for the room, then press "Add Room" \n 3. Fill in details and press "Save Room"`);
  }
  const saveCapacityUpdate = async () => {
    if (!editingRoomId) return;

    const capacity = parseInt(editCapacity);
    if (isNaN(capacity) || capacity < 1) {
      Alert.alert('Error', 'Please enter a valid capacity (minimum 1)');
      return;
    }

    try {
      await updateRoomCapacity(editingRoomId, capacity);
      Alert.alert('Success', 'Room capacity updated');
      setEditingRoomId(null);
      setEditCapacity('');
    } catch (error) {
      Alert.alert('Error', 'Failed to update capacity');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView}>
        <View style={styles.header}>
          <Pressable onPress={showInstructions}>         
            <Ionicons name="help" style={{ fontSize: 24 }}/>
          </Pressable>
          <Text style={styles.title}>Map Creator</Text>
          <Pressable
            style={styles.addButton}
            onPress={() => setShowAddForm(!showAddForm)}
          >
            <Text style={styles.addButtonText}>
              {showAddForm ? 'Cancel' : 'Add Room'}
            </Text>
          </Pressable>
        </View>

        {/* Add Room Form */}
        {showAddForm && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Add New Room</Text>
            <TextInput
              style={styles.input}
              placeholder="Room Name (e.g., Room 7)"
              value={roomName}
              onChangeText={setRoomName}
            />
            <TextInput
              style={styles.input}
              placeholder="Max Capacity"
              value={maxCapacity}
              onChangeText={setMaxCapacity}
              keyboardType="numeric"
            />
            <Pressable style={styles.saveButton} onPress={handleAddRoom}>
              <Text style={styles.saveButtonText}>Save Room</Text>
            </Pressable>
          </View>
        )}

        {/* Grid Map Creator */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Visual Map Creator</Text>
          <Text style={styles.helperText}>
            Set grid dimensions to visualise room layout
          </Text>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.gridInput}
              placeholder="Rows"
              value={rows}
              onChangeText={setRows}
              keyboardType="numeric"
            />
            <TextInput
              style={styles.gridInput}
              placeholder="Columns"
              value={cols}
              onChangeText={setCols}
              keyboardType="numeric"
            />
          </View>
          {parseInt(rows) > 0 && parseInt(cols) > 0 && (
            <View style={styles.mapContainer}>
              <GridMap
                rows={parseInt(rows) || 0}
                cols={parseInt(cols) || 0}
                cellSize={48}
                saved={saved}
                selected={selected}
                onCellPress={handleCellPress}
              />
              <Pressable style={styles.clearButton} onPress={clearSelection}>
                <Text style={styles.clearButtonText}>Clear Selection</Text>
              </Pressable>
            </View>
          )}
            <View style={styles.keyContainer}>
              <View style={styles.keyItem}>
                <View style={[styles.keyBox, styles.selected]} />
                <Ionicons  name="triangle"/>
                <Text style={styles.label}>Selected</Text>
              </View>
          
              <View style={styles.keyItem}>
                <View style={[styles.keyBox, styles.saved]} />
                <Ionicons  name="square"/>
                <Text style={styles.label}>Saved</Text>
              </View>
            </View>
        </View>
          <View>
            <Pressable style={styles.saveButton} onPress={()=>{
              // construct map layout object
              const mapLayout:MapLayout={
                rows: parseInt(rows),
                columns: parseInt(cols),
                rooms: rooms.map((room)=>{
                  return {
                    name: room.name,
                    maxCapacity: room.maxCapacity,
                    cells: room.cells,
                  }
                })
              }
              console.log("Saving Map Layout to Server:", mapLayout);
              
              }} >
              <Text>Save Map Layout to Server</Text>
            </Pressable>
          </View>
        {/* Room List */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Current Rooms</Text>
          {rooms.length > 0 ? (
            rooms.map((room) => (
              <View key={room.id} style={styles.roomItem}>
                <View style={styles.roomInfo}>
                  <Text style={styles.roomItemName}>{room.name}</Text>
                  {editingRoomId === room.id ? (
                    <View style={styles.editForm}>
                      <TextInput
                        style={styles.capacityInput}
                        placeholder="New Capacity"
                        value={editCapacity}
                        onChangeText={setEditCapacity}
                        keyboardType="numeric"
                      />
                      <Pressable
                        style={styles.saveCapacityButton}
                        onPress={saveCapacityUpdate}
                      >
                        <Text style={styles.saveCapacityText}>Save</Text>
                      </Pressable>
                      <Pressable
                        style={styles.cancelButton}
                        onPress={() => {
                          setEditingRoomId(null);
                          setEditCapacity('');
                        }}
                      >
                        <Text style={styles.cancelText}>Cancel</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Text style={styles.roomItemCapacity}>
                      Max Capacity: {room.maxCapacity}
                    </Text>
                  )}
                </View>
                {editingRoomId !== room.id && (
                  <View style={styles.roomActions}>
                    <Pressable
                      style={styles.editButton}
                      onPress={() => handleUpdateCapacity(room.id, room.maxCapacity)}
                    >
                      <Text style={styles.editButtonText}>Edit Capacity</Text>
                    </Pressable>
                    <Pressable
                      style={styles.removeButton}
                      onPress={() => handleRemoveRoom(room.id, room.name)}
                    >
                      <Text style={styles.removeButtonText}>Remove</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ))
          ) : (
            <Text style={styles.emptyText}>No rooms created yet</Text>
          )}
        </View>
      </ScrollView>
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
    keyContainer: {
    flexDirection: "row",
    gap: 16,
    marginVertical: 8,
    alignItems: "center",
  },
  keyItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  keyBox: {
    width: 14,
    height: 14,
    borderRadius: 3,
  },
  selected: {
    backgroundColor: "#2069f1",
  },
  saved: {
    backgroundColor: "#52ec5f",
  },
  label: {
    fontSize: 12,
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
    backgroundColor: '#2069f1',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  addButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  section: {
    backgroundColor: '#fff',
    margin: 16,
    padding: 16,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
  },
  helperText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 12,
    backgroundColor: '#f9f9f9',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  gridInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#f9f9f9',
  },
  mapContainer: {
    alignItems: 'center',
    marginTop: 16,
  },
  saveButton: {
    backgroundColor: '#4caf50',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  clearButton: {
    marginTop: 16,
    padding: 12,
    backgroundColor: '#ff9800',
    borderRadius: 8,
    alignItems: 'center',
  },
  clearButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  roomItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    marginBottom: 12,
    backgroundColor: '#f9f9f9',
  },
  roomInfo: {
    flex: 1,
  },
  roomItemName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  roomItemCapacity: {
    fontSize: 14,
    color: '#666',
  },
  roomActions: {
    flexDirection: 'row',
    gap: 8,
  },
  editButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#2069f1',
    borderRadius: 6,
  },
  editButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  removeButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#d32f2f',
    borderRadius: 6,
  },
  removeButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  emptyText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    padding: 20,
    fontStyle: 'italic',
  },
  editForm: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  capacityInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 6,
    padding: 8,
    fontSize: 14,
    backgroundColor: '#fff',
  },
  saveCapacityButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#4caf50',
    borderRadius: 6,
  },
  saveCapacityText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  cancelButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#999',
    borderRadius: 6,
  },
  cancelText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
});
