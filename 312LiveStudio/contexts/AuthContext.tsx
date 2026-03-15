import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { User, UserRole } from "@/types/user";
import { USERS } from "@/data/users";

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  signIn: (
    email: string,
    password: string,
  ) => Promise<{ success: boolean; error?: string }>;
  signOut: () => Promise<void>;
  role: UserRole | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const STORAGE_KEY = "@auth_user";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Load saved session on mount
    loadSession();
  }, []);

  const loadSession = async () => {
    try {
      const savedUser = await AsyncStorage.getItem(STORAGE_KEY);

      console.log("🔍 STORAGE_KEY:", STORAGE_KEY);
      console.log("🔍 Loaded user from storage:", savedUser);

      if (savedUser) {
        const parsedUser = JSON.parse(savedUser);
        console.log("✅ Parsed user:", parsedUser);
        setUser(parsedUser);
      } else {
        console.log("❌ No user found in storage");
      }
    } catch (error) {
      console.error("🚨 Error loading session:", error);
    } finally {
      setIsLoading(false);
    }
  };
  const signIn = async (
    email: string,
    password: string,
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      // Find user by email and password
      const foundUser = USERS.find(
        (u) =>
          u.email.toLowerCase() === email.toLowerCase() &&
          u.password === password,
      );

      if (!foundUser) {
        return { success: false, error: "Invalid email or password" };
      }

      const userToSave = { ...foundUser };
      setUser(userToSave);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(userToSave));

      return { success: true };
    } catch (error) {
      console.error("Error signing in:", error);
      return { success: false, error: "An error occurred during sign in" };
    }
  };

  const signOut = async () => {
    try {
      setUser(null);
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        signIn,
        signOut,
        role: user?.role || null,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
