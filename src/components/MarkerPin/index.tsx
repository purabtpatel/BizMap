import { View, StyleSheet } from 'react-native';
import { LeadType, LeadStatus } from '../../types';

const STATUS_COLORS: Record<LeadStatus, string> = {
  planned: '#7C3AED',
  no_answer: '#F59E0B',
  not_interested: '#EF4444',
  follow_up: '#3B82F6',
  converted: '#10B981',
  do_not_contact: '#6B7280',
};

const TYPE_COLORS: Record<LeadType, string> = {
  business: '#4A8EF5',
  residential: '#FFFFFF',
};

interface Props {
  type: LeadType;
  status?: LeadStatus;
}

export function MarkerPin({ type, status }: Props) {
  const color = status ? STATUS_COLORS[status] : TYPE_COLORS[type];
  const isLight = !status && type === 'residential';

  return (
    <View
      style={[
        styles.pin,
        {
          backgroundColor: color,
          borderColor: isLight ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.35)',
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  pin: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 3,
    elevation: 4,
  },
});
