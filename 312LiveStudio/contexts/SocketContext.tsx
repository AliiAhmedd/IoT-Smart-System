import React, { createContext, ReactNode, useContext, useEffect, useRef } from 'react';



const SocketContext = createContext<SocketContextValue | null>(null);
type SocketContextValue = {
  send: (message: any) => void;
};
export default function SocketProvider({ children }: { children: ReactNode }) {

  const socketRef = useRef<any>(null);
  useEffect(()=>{
    const ws = new WebSocket('ws://127.0.0.1:3000/ws');
    socketRef.current = ws;

    ws.onopen = () => {
      console.log('Connected to WS server');
    };
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      console.log('Received message:', data);
      switch(data.type) 
      {
        case 'ALARM':
          console.log(`Alarm received: ${data.roomID}`);
          break;
        case 'STAFF_IN_OUT':
          const roomID = data.payload.roomID;
          const staffID = data.payload.staffID;
          console.log(`Staff in/out event: ${data.payload}`);
          console.log(`Room ID: ${roomID}, Staff ID: ${staffID}`);
          break;
        default:
          console.warn("Unknown msg type received ",data);
          break;
      };    

    ws.onclose = ()=>{
      console.log('Socket closed');
    };
    ws.onerror = (error) => {
      console.error('Socket error:', error);
    };
    return () => {
      ws.close();
    };
    
  }},[]) // on init open socket

  const send = (message: any) => {
    const ws = socketRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      console.warn("WS not connected yet — cannot send");
      return;
    }
    ws.send(JSON.stringify(message)); // useRef means it stays persistent and doesnt need to rerender at all.
  };
    
  return (
    <SocketContext.Provider value = {{
      send
      }}>
      {children}
    </SocketContext.Provider>
  )
}
export function useSocket() {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
}

