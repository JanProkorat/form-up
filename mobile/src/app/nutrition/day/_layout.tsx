import { Stack } from 'expo-router';

/** The nutrition day's own stack: a meal, and the add-food search and amount pages opened from it. */
export default function NutritionDayLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
