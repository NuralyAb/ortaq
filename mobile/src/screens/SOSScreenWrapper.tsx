import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import SOSScreen from './SOSScreen';
import { RootStackParamList } from '../navigation/AppNavigator';

export default function SOSScreenWrapper() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <SOSScreen
      onClose={() => navigation.goBack()}
      onOpenChat={() => {
        navigation.goBack();
        // Small delay to let the modal close, then switch tab
        setTimeout(() => {
          navigation.navigate('MainTabs', { screen: 'Chat' } as any);
        }, 300);
      }}
    />
  );
}
