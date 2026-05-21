import { View, Text, StyleSheet } from 'react-native';

export default function LeadsScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Leads — Phase 4</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0E1A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    color: 'rgba(255,255,255,0.4)',
    fontSize: 16,
  },
});
