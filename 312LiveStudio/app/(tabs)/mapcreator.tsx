import React, { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import GridMap from "../../components/GridMap";

export default function mapCreator() {
  const [rows, setRows] = useState("");
  const [cols, setCols] = useState("");
  const [roomName,setRoomName] = useState("");
  const [maxOccupancy,setMaxOccupancy] = useState("");
  const [showForm,setShowForm] = useState(false);
  const [selected,setSelected] = useState<Set<number>>(new Set());
  const [saved,setSaved] = useState<Set<number>>(new Set());
  const cellSize=16;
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
  const clearSelection = ()=>{
    console.log("Clearing selection");
    setSelected(new Set());
  }
  const saveRoom = ()=>{
    console.log("Saving Room");
    console.log("Room Name:", roomName);
    console.log("Max Occupancy:", maxOccupancy);
    console.log("Selected Cells:", Array.from(selected));
    setSaved(prev => new Set([...prev, ...selected]));
    
    // clear form.
    setRoomName("");
    setMaxOccupancy("");
    setSelected(new Set());
    setShowForm(false);
    
  }
  const checkVals = ()=>{
    console.log("Saved Cells:", Array.from(saved));
    console.log("Room Name:", roomName);
    console.log("Max Occupancy:", maxOccupancy);
    console.log("Selected Cells:", Array.from(selected));
  }
  return (
    <SafeAreaView
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <View>
      <Text>To Add your first room:</Text>
      <Text>1. Select the Map Size</Text>
      <Text>2. Add a room by selecting the squares for this room then press "Add Room"</Text>
      <Text>3. Fill in the room details and press "Save Room"</Text>
      </View>
      <Text>Map</Text>
      <TextInput 
        accessible={true}
        accessibilityLabel="Rows Input"
        //style = {styles.input}
        value={rows}
        onChangeText={(rows) => setRows(rows)}
        keyboardType="numeric"
        placeholder="Rows:"
      />
      <TextInput 
        accessible={true}
        accessibilityLabel="Columns Input"
        //style = {styles.input}
        value={cols}
        onChangeText={(cols) => setCols(cols)}
        keyboardType="numeric"
        inputMode="numeric"
        placeholder="Columns:"
      />

      {/*add validation*/}
      <GridMap
        rows = {parseInt(rows) || 0}
        cols = {parseInt(cols) || 0}
        cellSize= {48}
        selected = {selected}
        saved = {saved}
        onCellPress = {handleCellPress}
      />
      <View>
        <Pressable
          onPress={()=>setShowForm(true)}
        >
          <Text>
            Add Room
          </Text>
        </Pressable>      
      <Pressable
        onPress={clearSelection}
        >
          <Text style={styles.clearBtn}>
            Clear Selection
          </Text>
        </Pressable>
      </View>
      {showForm && (
        <View>
          <Text>Room Name:
            <TextInput
                value={roomName}
                accessible={true}
                accessibilityLabel="Room Name Input"
                onChangeText={(roomName)=>setRoomName(roomName)}
                placeholder='...'
            ></TextInput>
        </Text>
        <Text>Room Max Occupancy:
            <TextInput
                value={maxOccupancy}
                accessible={true}
                accessibilityLabel="Room Max Occupancy Input"
                onChangeText={(maxOccupancy)=>setMaxOccupancy(maxOccupancy)}
                placeholder='...'
            ></TextInput>
        </Text>
        <Pressable
          onPress={saveRoom}
        >
          <Text>
            Save Room
          </Text>
        </Pressable>
        </View>)}

        <Pressable
          onPress={checkVals}
        >
          <Text>
            Check Values
          </Text>
        </Pressable>
      <View style={styles.keyContainer}>
      <View style={styles.keyItem}>
        <View style={[styles.keyBox, styles.selected]} />
        <Text style={styles.label}>Selected</Text>
      </View>

      <View style={styles.keyItem}>
        <View style={[styles.keyBox, styles.saved]} />
        <Text style={styles.label}>Saved</Text>
      </View>
    </View>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  clearBtn:{
    color:'red'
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
})
