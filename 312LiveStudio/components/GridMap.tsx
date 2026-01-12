import { Pressable, StyleSheet } from "react-native";
import { memo } from "react";

type gridMapProps={
    rows:number;
    cols:number;
}
type gridCell={
    selected:boolean;
    onPress:()=>void;
}

const Cell = memo(function Cell({selected, onPress}:gridCell) {
    return (
        <Pressable onPress={onPress} style={[styles.cell, { width: 5, height: 5 }, selected && styles.cellSelected]}/>
    );
});



const styles = StyleSheet.create({
  cell: {
    borderWidth: 1,
    borderColor: "#ccc",
  },
  cellSelected: {
    backgroundColor: "#999",
  },
});