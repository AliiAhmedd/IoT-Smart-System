import { useState } from "react";
import { TextInput, Text, View, } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function mapCreator() {
  const [rows, setRows] = useState("");
  const [cols, setCols] = useState("");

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

      

    </SafeAreaView>
  );
}
