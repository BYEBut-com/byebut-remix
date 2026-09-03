import 'package:hive/hive.dart';
import 'package:shared_preferences/shared_preferences.dart';

class LocalStorageService {
  static const String _devicesBox = 'devices';
  static const String _telemetryBox = 'telemetry';
  static const String _alertsBox = 'alerts';
  static const String _settingsBox = 'settings';
  static const String _offlineQueueBox = 'offline_queue';

  static Future<void> init() async {
    await Hive.initFlutter();
    
    // Open boxes
    await Hive.openBox<Map<String, dynamic>>(_devicesBox);
    await Hive.openBox<Map<String, dynamic>>(_telemetryBox);
    await Hive.openBox<Map<String, dynamic>>(_alertsBox);
    await Hive.openBox<Map<String, dynamic>>(_settingsBox);
    await Hive.openBox<Map<String, dynamic>>(_offlineQueueBox);
  }

  // ========== Devices Storage ==========
  static Future<void> saveDevices(List<Map<String, dynamic>> devices) async {
    final box = Hive.box<Map<String, dynamic>>(_devicesBox);
    await box.clear();
    
    for (final device in devices) {
      final deviceId = device['id']?.toString() ?? device['device_id'];
      if (deviceId != null) {
        await box.put(deviceId, device);
      }
    }
  }

  static List<Map<String, dynamic>> getDevices() {
    final box = Hive.box<Map<String, dynamic>>(_devicesBox);
    return box.values.toList();
  }

  static Future<void> saveDevice(Map<String, dynamic> device) async {
    final deviceId = device['id']?.toString() ?? device['device_id'];
    if (deviceId != null) {
      final box = Hive.box<Map<String, dynamic>>(_devicesBox);
      await box.put(deviceId, device);
    }
  }

  static Future<void> deleteDevice(String deviceId) async {
    final box = Hive.box<Map<String, dynamic>>(_devicesBox);
    await box.delete(deviceId);
  }

  static Map<String, dynamic>? getDevice(String deviceId) {
    final box = Hive.box<Map<String, dynamic>>(_devicesBox);
    return box.get(deviceId);
  }

  // ========== Telemetry Storage ==========
  static Future<void> saveTelemetry(
    String deviceId,
    List<Map<String, dynamic>> telemetryData,
  ) async {
    final box = Hive.box<Map<String, dynamic>>(_telemetryBox);
    final key = 'device_$deviceId';
    
    final existingData = box.get(key, defaultValue: {'data': []});
    final combinedData = [
      ...(existingData['data'] as List),
      ...telemetryData,
    ];
    
    // Keep only last 1000 records to prevent storage bloat
    final limitedData = combinedData.length > 1000
        ? combinedData.sublist(combinedData.length - 1000)
        : combinedData;
    
    await box.put(key, {
      'device_id': deviceId,
      'data': limitedData,
      'last_updated': DateTime.now().toIso8601String(),
    });
  }

  static List<Map<String, dynamic>> getTelemetry(String deviceId) {
    final box = Hive.box<Map<String, dynamic>>(_telemetryBox);
    final key = 'device_$deviceId';
    final data = box.get(key, defaultValue: {'data': []});
    return (data['data'] as List).cast<Map<String, dynamic>>();
  }

  // ========== Alerts Storage ==========
  static Future<void> saveAlerts(List<Map<String, dynamic>> alerts) async {
    final box = Hive.box<Map<String, dynamic>>(_alertsBox);
    await box.clear();
    
    for (final alert in alerts) {
      final alertId = alert['id']?.toString();
      if (alertId != null) {
        await box.put(alertId, alert);
      }
    }
  }

  static List<Map<String, dynamic>> getAlerts() {
    final box = Hive.box<Map<String, dynamic>>(_alertsBox);
    return box.values.toList();
  }

  static Future<void> markAlertAsRead(String alertId) async {
    final box = Hive.box<Map<String, dynamic>>(_alertsBox);
    final alert = box.get(alertId);
    if (alert != null) {
      alert['is_read'] = true;
      await box.put(alertId, alert);
    }
  }

  static Future<void> markAlertAsDismissed(String alertId) async {
    final box = Hive.box<Map<String, dynamic>>(_alertsBox);
    final alert = box.get(alertId);
    if (alert != null) {
      alert['is_dismissed'] = true;
      await box.put(alertId, alert);
    }
  }

  static int getUnreadAlertsCount() {
    final alerts = getAlerts();
    return alerts.where((alert) => alert['is_read'] != true).length;
  }

  // ========== Settings Storage ==========
  static Future<void> saveSettings(Map<String, dynamic> settings) async {
    final box = Hive.box<Map<String, dynamic>>(_settingsBox);
    await box.put('user_settings', settings);
  }

  static Map<String, dynamic> getSettings() {
    final box = Hive.box<Map<String, dynamic>>(_settingsBox);
    return box.get('user_settings', defaultValue: {});
  }

  static Future<void> updateSetting(String key, dynamic value) async {
    final box = Hive.box<Map<String, dynamic>>(_settingsBox);
    final settings = box.get('user_settings', defaultValue: {});
    settings[key] = value;
    await box.put('user_settings', settings);
  }

  // ========== Offline Queue Storage ==========
  static Future<void> addToOfflineQueue(String operation, dynamic data) async {
    final box = Hive.box<Map<String, dynamic>>(_offlineQueueBox);
    final queueId = '${DateTime.now().millisecondsSinceEpoch}_${operation}';
    
    await box.put(queueId, {
      'operation': operation,
      'data': data,
      'created_at': DateTime.now().toIso8601String(),
      'attempts': 0,
      'status': 'pending',
    });
  }

  static List<Map<String, dynamic>> getOfflineQueue() {
    final box = Hive.box<Map<String, dynamic>>(_offlineQueueBox);
    return box.values.toList();
  }

  static Future<void> updateQueueItem(
    String queueId,
    Map<String, dynamic> updates,
  ) async {
    final box = Hive.box<Map<String, dynamic>>(_offlineQueueBox);
    final item = box.get(queueId);
    if (item != null) {
      item.addAll(updates);
      await box.put(queueId, item);
    }
  }

  static Future<void> removeFromQueue(String queueId) async {
    final box = Hive.box<Map<String, dynamic>>(_offlineQueueBox);
    await box.delete(queueId);
  }

  static Future<void> clearProcessedQueueItems() async {
    final box = Hive.box<Map<String, dynamic>>(_offlineQueueBox);
    final items = box.values.toList();
    
    for (final item in items) {
      if (item['status'] == 'completed' || item['status'] == 'failed') {
        await box.delete(item['queueId'] ?? '');
      }
    }
  }

  // ========== Shared Preferences (for simple key-value storage) ==========
  static Future<void> setString(String key, String value) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(key, value);
  }

  static Future<String?> getString(String key) async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(key);
  }

  static Future<void> setBool(String key, bool value) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(key, value);
  }

  static Future<bool?> getBool(String key) async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getBool(key);
  }

  static Future<void> setInt(String key, int value) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setInt(key, value);
  }

  static Future<int?> getInt(String key) async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getInt(key);
  }

  static Future<void> setDouble(String key, double value) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setDouble(key, value);
  }

  static Future<double?> getDouble(String key) async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getDouble(key);
  }

  static Future<void> setStringList(String key, List<String> value) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setStringList(key, value);
  }

  static Future<List<String>?> getStringList(String key) async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getStringList(key);
  }

  static Future<void> remove(String key) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(key);
  }

  static Future<bool> containsKey(String key) async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.containsKey(key);
  }

  static Future<void> clearAll() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.clear();
    
    // Clear Hive boxes
    final boxes = [
      _devicesBox,
      _telemetryBox,
      _alertsBox,
      _settingsBox,
      _offlineQueueBox,
    ];
    
    for (final boxName in boxes) {
      try {
        final box = Hive.box<Map<String, dynamic>>(boxName);
        await box.clear();
      } catch (e) {
        print('Error clearing box $boxName: $e');
      }
    }
  }

  // ========== Utility Methods ==========
  static Future<void> clearExpiredData() async {
    final now = DateTime.now();
    final oneWeekAgo = now.subtract(const Duration(days: 7));
    
    // Clear old telemetry data
    final telemetryBox = Hive.box<Map<String, dynamic>>(_telemetryBox);
    for (final key in telemetryBox.keys) {
      final data = telemetryBox.get(key);
      if (data != null && data['last_updated'] != null) {
        final lastUpdated = DateTime.tryParse(data['last_updated'] ?? '');
        if (lastUpdated != null && lastUpdated.isBefore(oneWeekAgo)) {
          await telemetryBox.delete(key);
        }
      }
    }
    
    // Clear old alerts (keep only from last month)
    final alertsBox = Hive.box<Map<String, dynamic>>(_alertsBox);
    final oneMonthAgo = now.subtract(const Duration(days: 30));
    
    for (final key in alertsBox.keys) {
      final alert = alertsBox.get(key);
      if (alert != null && alert['created_at'] != null) {
        final createdAt = DateTime.tryParse(alert['created_at'] ?? '');
        if (createdAt != null && createdAt.isBefore(oneMonthAgo)) {
          await alertsBox.delete(key);
        }
      }
    }
  }

  static Future<int> getStorageSize() async {
    int totalSize = 0;
    
    // Get Hive storage size
    final boxes = [
      _devicesBox,
      _telemetryBox,
      _alertsBox,
      _settingsBox,
      _offlineQueueBox,
    ];
    
    for (final boxName in boxes) {
      try {
        final box = Hive.box<Map<String, dynamic>>(boxName);
        totalSize += box.length * 100; // Approximate size per entry
      } catch (e) {
        print('Error calculating size for box $boxName: $e');
      }
    }
    
    return totalSize;
  }

  static Future<void> backupToFile() async {
    // This would be implemented to backup data to a file
    // For now, it's a placeholder
    print('Backup functionality not yet implemented');
  }

  static Future<void> restoreFromFile() async {
    // This would be implemented to restore data from a file
    // For now, it's a placeholder
    print('Restore functionality not yet implemented');
  }
}