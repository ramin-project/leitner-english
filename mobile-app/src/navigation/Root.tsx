import { Ionicons } from "@expo/vector-icons";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { DictionaryScreen } from "../screens/DictionaryScreen";
import { ReadingScreen } from "../screens/ReadingScreen";
import { ReviewScreen } from "../screens/ReviewScreen";
import { ConnectExtensionScreen } from "../screens/ConnectExtensionScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import { WordDetailScreen } from "../screens/WordDetailScreen";
import { WordsScreen } from "../screens/WordsScreen";
import { theme } from "../theme";
import type { TabParamList, WordsStackParamList } from "./types";

const Tab = createBottomTabNavigator<TabParamList>();
const Stack = createNativeStackNavigator<WordsStackParamList>();

function WordsStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.bg },
        headerTintColor: theme.colors.ink,
        headerTitleStyle: { fontFamily: theme.fonts.persianBold },
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="WordList" component={WordsScreen} options={{ title: "لغات و تنظیمات" }} />
      <Stack.Screen name="WordDetail" component={WordDetailScreen} options={{ title: "واژه" }} />
      <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: "تنظیمات لایتنر" }} />
      <Stack.Screen name="ConnectExtension" component={ConnectExtensionScreen} options={{ title: "اتصال افزونه کروم" }} />
    </Stack.Navigator>
  );
}

export function RootNavigator() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.bg },
        headerTitleStyle: { fontFamily: theme.fonts.persianBold, color: theme.colors.ink },
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: theme.colors.card, borderTopColor: theme.colors.line },
        tabBarActiveTintColor: theme.colors.teal,
        tabBarInactiveTintColor: theme.colors.muted,
        tabBarLabelStyle: { fontFamily: theme.fonts.persianMedium, fontSize: 11 },
      }}
    >
      <Tab.Screen
        name="Review"
        component={ReviewScreen}
        options={{
          title: "مرور لایتنر",
          tabBarLabel: "مرور",
          tabBarIcon: ({ color, size }) => <Ionicons name="albums-outline" color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Reading"
        component={ReadingScreen}
        options={{
          title: "متن روزانه",
          tabBarLabel: "متن",
          tabBarIcon: ({ color, size }) => <Ionicons name="book-outline" color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Dictionary"
        component={DictionaryScreen}
        options={{
          title: "دیکشنری",
          tabBarLabel: "دیکشنری",
          tabBarIcon: ({ color, size }) => <Ionicons name="search-outline" color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Words"
        component={WordsStack}
        options={{
          headerShown: false,
          title: "لغات",
          tabBarLabel: "لغات",
          tabBarIcon: ({ color, size }) => <Ionicons name="layers-outline" color={color} size={size} />,
        }}
      />
    </Tab.Navigator>
  );
}
