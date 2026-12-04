import React, { useState, useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../contexts/AuthContext';
import { useNotifications } from '../contexts/NotificationContext';
import { colors } from '../constants/theme';

// Auth screens
import OnboardingScreen from '../screens/onboarding/OnboardingScreen';
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';

// Tab screens
import HomeScreen from '../screens/tabs/HomeScreen';
import DiaryScreen from '../screens/tabs/DiaryScreen';
import ChatScreen from '../screens/tabs/ChatScreen';
import CommunityScreen from '../screens/tabs/CommunityScreen';
import ProfileScreen from '../screens/tabs/ProfileScreen';

// Modal screens
import SOSScreenWrapper from '../screens/SOSScreenWrapper';
import NotificationPermissionScreen from '../screens/NotificationPermissionScreen';
import VpnProtectionScreen from '../screens/VpnProtectionScreen';

// ── Types ──

export type AuthStackParamList = {
  Onboarding: undefined;
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
};

export type TabParamList = {
  Home: undefined;
  Diary: undefined;
  Chat: undefined;
  Community: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  MainTabs: undefined;
  SOS: undefined;
  VpnProtection: undefined;
};

// ── Theme ──

const darkTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.accent,
    background: colors.bg,
    card: colors.bgCard,
    text: colors.text,
    border: colors.border,
    notification: colors.red,
  },
};

// ── Stacks ──

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();
const RootStack = createNativeStackNavigator<RootStackParamList>();

function AuthNavigator() {
  const { hasSeenOnboarding } = useAuth();

  return (
    <AuthStack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        animation: 'slide_from_right',
      }}
      initialRouteName={hasSeenOnboarding ? 'Login' : 'Onboarding'}
    >
      <AuthStack.Screen name="Onboarding" component={OnboardingScreen} />
      <AuthStack.Screen name="Login" component={LoginScreen} />
      <AuthStack.Screen name="Register" component={RegisterScreen} />
      <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
    </AuthStack.Navigator>
  );
}

type TabIconName = React.ComponentProps<typeof Ionicons>['name'];

const TAB_ICONS: Record<string, { active: TabIconName; inactive: TabIconName }> = {
  Home: { active: 'home', inactive: 'home-outline' },
  Diary: { active: 'pencil', inactive: 'pencil-outline' },
  Chat: { active: 'chatbubble', inactive: 'chatbubble-outline' },
  Community: { active: 'people', inactive: 'people-outline' },
  Profile: { active: 'person', inactive: 'person-outline' },
};

const TAB_LABELS: Record<string, string> = {
  Home: 'Главная',
  Diary: 'Дневник',
  Chat: 'Чат',
  Community: 'Сообщество',
  Profile: 'Профиль',
};

function TabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.bgCard,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 60,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textDim,
        tabBarLabelStyle: {
          fontSize: 11,
          fontFamily: 'Inter_500Medium',
        },
        tabBarLabel: TAB_LABELS[route.name] || route.name,
        tabBarIcon: ({ focused, color, size }) => {
          const icons = TAB_ICONS[route.name];
          const iconName = focused ? icons.active : icons.inactive;
          return <Ionicons name={iconName} size={22} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Diary" component={DiaryScreen} />
      <Tab.Screen name="Chat" component={ChatScreen} />
      <Tab.Screen name="Community" component={CommunityScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

function MainNavigator() {
  return (
    <RootStack.Navigator screenOptions={{ headerShown: false }}>
      <RootStack.Screen name="MainTabs" component={TabNavigator} />
      <RootStack.Screen
        name="SOS"
        component={SOSScreenWrapper}
        options={{
          presentation: 'fullScreenModal',
          animation: 'slide_from_bottom',
          contentStyle: { backgroundColor: colors.bg },
        }}
      />
      <RootStack.Screen
        name="VpnProtection"
        component={VpnProtectionScreen}
        options={{
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: colors.bg },
        }}
      />
    </RootStack.Navigator>
  );
}

// ── Root with notification permission flow ──

function AuthenticatedApp() {
  const { permissionGranted } = useNotifications();
  const [showPermissionScreen, setShowPermissionScreen] = useState(false);
  const [checkedPermission, setCheckedPermission] = useState(false);

  useEffect(() => {
    (async () => {
      const asked = await AsyncStorage.getItem('notification_permission_asked');
      if (!asked && permissionGranted === null) {
        // First time — don't show yet, wait for permission status
      }
      if (!asked && permissionGranted === false) {
        setShowPermissionScreen(true);
      }
      setCheckedPermission(true);
    })();
  }, [permissionGranted]);

  const handlePermissionDone = async () => {
    await AsyncStorage.setItem('notification_permission_asked', 'true');
    setShowPermissionScreen(false);
  };

  if (!checkedPermission) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (showPermissionScreen) {
    return <NotificationPermissionScreen onDone={handlePermissionDone} />;
  }

  return <MainNavigator />;
}

// ── Root ──

export default function AppNavigator() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <NavigationContainer theme={darkTheme}>
      {user ? <AuthenticatedApp /> : <AuthNavigator />}
    </NavigationContainer>
  );
}
