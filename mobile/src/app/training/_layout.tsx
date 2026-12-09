import { Stack } from 'expo-router';

/** The training stack: a session, its live workout and summary, and the full plan. */
export default function TrainingLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="session/[sessionId]" />
      <Stack.Screen name="workout/[sessionId]" options={{ gestureEnabled: false }} />
      <Stack.Screen name="summary/[logId]" options={{ gestureEnabled: false }} />
      <Stack.Screen name="plan/[planId]" />
    </Stack>
  );
}
