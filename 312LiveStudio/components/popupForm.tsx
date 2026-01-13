import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

export default function popupForm() {
    const [roomName,setRoomName] = useState("");
    const [maxOccupancy,setMaxOccupancy] = useState("");
  return (
    <View>
      <Text>Enter Room Details:</Text>
      <View>
            <Text>Room Name:
                <TextInput
                    value={roomName}
                    accessible={true}
                    accessibilityLabel="Room Name Input"
                    onSubmitEditing={()=>setRoomName(roomName)}
                    placeholder='Room name...'
                ></TextInput>
            </Text>
            <Text>Room Max Occupancy:
                <TextInput
                    value={maxOccupancy}
                    accessible={true}
                    accessibilityLabel="Room Max Occupancy Input"
                    onSubmitEditing={()=>setMaxOccupancy(maxOccupancy)}
                    placeholder='Occupancy...'
                ></TextInput>
            </Text>
            
      </View>
    </View>
  )
}

const styles = StyleSheet.create({})