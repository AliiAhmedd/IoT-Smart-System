import React, { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import GridMap from "../../components/GridMap";

export default function mapCreator() {
  const [rows, setRows] = useState("");
  const [cols, setCols] = useState("");
  const [selected,setSelected] = useState<Set<number>>(new Set());
  const cellSize=16;
  const handleCellPress = useCallback((index:number)=>{
    console.log("Cell pressed:", index);
    setSelected((prev) => {
      const next = new Set(prev);
      if(next.has(index)) next.delete(index); // deselect
      else next.add(index);
      console.log("Selected cells:", Array.from(next));
      //next(index).style.backgroundColor = "#2069f1";
      return next;
      
    });
  },[]);
  const clearSelection = ()=>{
    console.log("Clearing selection");
    setSelected(new Set());
  }
  const saveRoom = ()=>{
    console.log("Saving Room");
    
  }
  return (
    <SafeAreaView
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
      }}
    >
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
        onCellPress = {handleCellPress}
      />
      <View>
        <Pressable
          onPress={saveRoom}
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
      <popupForm />
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  clearBtn:{
    color:'red'
  }
})
