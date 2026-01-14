import { memo, useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

type gridMapProps={
    rows:number;
    cols:number;
    cellSize:number;
    selected:Set<number>;
    onCellPress:(index:number) => void;
}
type gridCell={
    index:number;
    selected:boolean;
    onPress:(index:number)=>void;
    size:number;
}

const Cell = memo(function Cell({index,selected,size, onPress}:gridCell) {
      
        return(
        <Pressable onPress={()=> onPress(index)} style={[styles.cell, { width: size, height: size }, selected && styles.cellSelected]}/>
        );
});

export default function GridMap({rows,cols,cellSize,selected,onCellPress}:gridMapProps ){
  const total = rows * cols;
  const indices = useMemo(()=> Array.from({length:total},(_,i)=>i),[total]);
  return (
    <View style = {[styles.grid,{width:cols*cellSize}]}>
      {indices.map((i)=>(
        <Cell
          key={i}
          index={i}
          selected={selected.has(i)}
          size={cellSize}
          onPress={() => onCellPress(i)}/>
      ))}
    </View>
    )

}

const styles = StyleSheet.create({
    grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  cell: {
    borderWidth: 1,
    borderColor: "#ccc",
  },
  cellSelected: {
    backgroundColor: "#2069f1",
  },
});