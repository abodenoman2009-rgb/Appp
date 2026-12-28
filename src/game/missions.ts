import type { GameModeId, MissionDefinition } from './types';

export interface GameModeInfo {
  id: GameModeId;
  name: string;
  arabicName: string;
  description: string;
}

export const GAME_MODES: GameModeInfo[] = [
  {
    id: 'free_roam',
    name: 'Free Roam',
    arabicName: 'التجوال الحر',
    description: 'Explore all of Ibb Governorate freely across streets, villages, and mountain passes.',
  },
  {
    id: 'taxi',
    name: 'Taxi Mode',
    arabicName: 'وضع التاكسي',
    description: 'Pick up passengers at real landmarks and deliver them smoothly to their destination.',
  },
  {
    id: 'delivery',
    name: 'Delivery Mode',
    arabicName: 'توصيل البضائع',
    description: 'Haul market cargo between Al Makhadir, Taiz Street, and the Old City with low damage.',
  },
  {
    id: 'highway',
    name: 'Highway Drive',
    arabicName: 'الطريق السريع',
    description: 'Fast checkpoint sprint along Ibb Ring Road and Yarim Highland Highway.',
  },
  {
    id: 'mountain',
    name: 'Mountain Challenge',
    arabicName: 'تحدي الجبال',
    description: 'Conquer the steep winding switchbacks of Jabal Ba’dan up to the valley overlook.',
  },
  {
    id: 'parking',
    name: 'Parking Challenge',
    arabicName: 'تحدي الركن',
    description: 'Precision bay parking inside Al Dhihar Market Lot without scraping a curb.',
  },
  {
    id: 'offroad',
    name: 'Off-Road Drive',
    arabicName: 'الطرق الوعرة',
    description: 'Navigate rough gravel agricultural terrace tracks and muddy farm lanes.',
  },
  {
    id: 'career',
    name: 'Career Missions',
    arabicName: 'المهام المهنية',
    description: 'Complete a curated series of driving jobs across Ibb to build your earnings.',
  },
  {
    id: 'traffic',
    name: 'Traffic Mode',
    arabicName: 'وضع الزحام',
    description: 'Navigate dense Taiz Street and Ring Road traffic safely obeying signals and flow.',
  },
];

export const MISSIONS: MissionDefinition[] = [
  {
    id: 'taxi_taiz_jiblah',
    mode: 'taxi',
    title: 'Taiz Street to Jiblah',
    arabicTitle: 'من شارع تعز إلى جبلة',
    description: 'Pick up passengers near Taiz Street Market and drive them safely to Queen Arwa Mosque in Jiblah.',
    rewardYer: 12000,
    timeLimitS: 165,
    recommendedVehicleId: 'ibb_taxi',
    spawnPos: { x: 4, z: 95, yaw: Math.PI },
    waypoints: [
      { x: 12, z: 168, radius: 13, label: 'Taiz Street Market', arabicLabel: 'سوق شارع تعز' },
      { x: -122, z: 244, radius: 15, label: 'South Ring Junction', arabicLabel: 'جولة الدائري الجنوبية' },
      { x: -392, z: 440, radius: 15, label: 'Queen Arwa Mosque, Jiblah', arabicLabel: 'جامع الملكة أروى' },
    ],
  },
  {
    id: 'taxi_center_mashannah',
    mode: 'taxi',
    title: 'City Center to Al Mashannah',
    arabicTitle: 'وسط المدينة إلى المشنة',
    description: 'Short urban fare climbing from the central roundabout up to the Old City hillside.',
    rewardYer: 6500,
    timeLimitS: 90,
    recommendedVehicleId: 'ibb_taxi',
    spawnPos: { x: 0, z: 28, yaw: 0 },
    waypoints: [
      { x: 26, z: -2, radius: 12, label: 'Roundabout East Exit', arabicLabel: 'مخرج الدوار الشرقي' },
      { x: 155, z: -26, radius: 13, label: 'Al Mashannah Plaza', arabicLabel: 'ساحة المشنة' },
    ],
  },
  {
    id: 'delivery_makhadir_taiz',
    mode: 'delivery',
    title: 'Fresh Produce to Taiz Souq',
    arabicTitle: 'توصيل خضار إلى سوق تعز',
    description: 'Carry agricultural produce from Al Makhadir valley to Taiz Street Market without heavy impacts.',
    rewardYer: 18500,
    timeLimitS: 190,
    recommendedVehicleId: 'cargo_truck',
    requireLowDamage: true,
    spawnPos: { x: -140, z: -480, yaw: Math.PI + 0.5 },
    waypoints: [
      { x: -96, z: -412, radius: 15, label: 'Al Makhadir Farm Loading', arabicLabel: 'تحميل سوق المخادر' },
      { x: 2, z: -265, radius: 16, label: 'Yarim Junction', arabicLabel: 'تقاطع يريم' },
      { x: 12, z: 168, radius: 14, label: 'Taiz Street Souq', arabicLabel: 'سوق شارع تعز' },
    ],
  },
  {
    id: 'highway_ring_loop',
    mode: 'highway',
    title: 'Ibb Ring Road Express',
    arabicTitle: 'سباق الخط الدائري',
    description: 'Complete a high-speed lap around the entire Ibb Ring Road passing every district junction.',
    rewardYer: 15000,
    timeLimitS: 150,
    recommendedVehicleId: 'lc_2022',
    spawnPos: { x: 2, z: -265, yaw: -Math.PI / 2 },
    waypoints: [
      { x: 265, z: -12, radius: 16, label: 'East Ring (Ba’dan Turn)', arabicLabel: 'الدائري الشرقي' },
      { x: 14, z: 258, radius: 16, label: 'South Ring (Taiz St)', arabicLabel: 'الدائري الجنوبي' },
      { x: -272, z: 18, radius: 16, label: 'West Ring (Al Udayn)', arabicLabel: 'الدائري الغربي' },
      { x: 2, z: -265, radius: 16, label: 'North Ring Finish', arabicLabel: 'الدائري الشمالي' },
    ],
  },
  {
    id: 'mountain_badan_ascent',
    mode: 'mountain',
    title: 'Jabal Ba’dan Climb',
    arabicTitle: 'تحدي صعود بعدان',
    description: 'Ascend the steep terraced switchbacks of Ba’dan to reach the panoramic overlook above the clouds.',
    rewardYer: 22000,
    timeLimitS: 160,
    recommendedVehicleId: 'lc_2007_gxr',
    spawnPos: { x: 265, z: -12, yaw: -1.1 },
    waypoints: [
      { x: 404, z: -58, radius: 14, label: 'Mid-Terrace Switchback', arabicLabel: 'منعطف المدرجات' },
      { x: 528, z: 34, radius: 14, label: 'High Ridge Bend', arabicLabel: 'قمة المنعطف' },
      { x: 615, z: -118, radius: 16, label: 'Ba’dan Overlook Summit', arabicLabel: 'مطل بعدان' },
    ],
  },
  {
    id: 'parking_dhihar_bay',
    mode: 'parking',
    title: 'Al Dhihar Market Parking',
    arabicTitle: 'ركن السوق في الظهار',
    description: 'Pull into Al Dhihar Avenue and park smoothly inside the designated yellow bay.',
    rewardYer: 9500,
    timeLimitS: 95,
    recommendedVehicleId: 'prado_2016',
    spawnPos: { x: -110, z: 18, yaw: Math.PI / 2 },
    waypoints: [
      { x: -148, z: 56, radius: 7.5, label: 'Al Dhihar Parking Bay', arabicLabel: 'موقف الظهار' },
    ],
  },
  {
    id: 'offroad_terrace_run',
    mode: 'offroad',
    title: 'Terrace Gravel Expedition',
    arabicTitle: 'رحلة المدرجات الوعرة',
    description: 'Test your 4x4 across the gravel agricultural ridge connecting Ba’dan to Yarim Road.',
    rewardYer: 20000,
    timeLimitS: 170,
    recommendedVehicleId: 'hilux_2018',
    spawnPos: { x: 468, z: -20, yaw: 0.25 },
    waypoints: [
      { x: 445, z: -135, radius: 15, label: 'North Ridge Trail', arabicLabel: 'مسار الجبل الشمالي' },
      { x: 270, z: -328, radius: 15, label: 'Terrace Crossing', arabicLabel: 'تقاطع المدرجات' },
      { x: 22, z: -365, radius: 16, label: 'Yarim Highway Rejoin', arabicLabel: 'العودة لطريق يريم' },
    ],
  },
  {
    id: 'career_full_tour',
    mode: 'career',
    title: 'Grand Tour of Ibb',
    arabicTitle: 'جولة إب الكبرى',
    description: 'Visit Al Dhihar, Taiz Street, Al Mashannah, and Yarim Road in a single career run.',
    rewardYer: 30000,
    timeLimitS: 240,
    recommendedVehicleId: 'lc_2007_gxr',
    spawnPos: { x: 0, z: 32, yaw: Math.PI },
    waypoints: [
      { x: 10, z: 170, radius: 15, label: 'Taiz Street', arabicLabel: 'شارع تعز' },
      { x: -165, z: 28, radius: 15, label: 'Al Dhihar', arabicLabel: 'الظهار' },
      { x: 155, z: -26, radius: 15, label: 'Al Mashannah', arabicLabel: 'المشنة' },
      { x: 22, z: -365, radius: 16, label: 'Yarim Road', arabicLabel: 'طريق يريم' },
    ],
  },
  {
    id: 'traffic_rush_hour',
    mode: 'traffic',
    title: 'Taiz Street Rush Hour',
    arabicTitle: 'زحام شارع تعز',
    description: 'Weave smoothly through busy urban intersections from City Center to South Ring Junction.',
    rewardYer: 14000,
    timeLimitS: 135,
    recommendedVehicleId: 'corolla_2015',
    requireLowDamage: true,
    spawnPos: { x: 3.5, z: 46, yaw: Math.PI },
    waypoints: [
      { x: 10, z: 170, radius: 14, label: 'Taiz Street Market', arabicLabel: 'سوق شارع تعز' },
      { x: 14, z: 258, radius: 15, label: 'South Ring Junction', arabicLabel: 'الدائري الجنوبي' },
      { x: -165, z: 28, radius: 15, label: 'Al Dhihar Plaza', arabicLabel: 'ساحة الظهار' },
    ],
  },
];

export function getMissionByMode(mode: GameModeId): MissionDefinition | null {
  if (mode === 'free_roam') return null;
  return MISSIONS.find((m) => m.mode === mode) ?? null;
}

export function formatYer(amount: number): string {
  return `${Math.round(amount).toLocaleString('en-US')} YER`;
}
