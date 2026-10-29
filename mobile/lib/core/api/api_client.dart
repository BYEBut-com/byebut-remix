import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:flutter/foundation.dart';

import '../services/auth_service.dart';

class ApiClient {
  static final ApiClient _instance = ApiClient._internal();
  factory ApiClient() => _instance;
  ApiClient._internal();

  String get _baseUrl {
    if (kDebugMode) {
      return 'http://localhost:3002/api';
    } else {
      return 'https://api.byebut.com/api';
    }
  }

  Future<Map<String, dynamic>> _makeRequest({
    required String method,
    required String endpoint,
    Map<String, dynamic>? body,
    Map<String, String>? headers,
    bool requiresAuth = true,
  }) async {
    final authService = AuthService();
    final uri = Uri.parse('$_baseUrl$endpoint');

    // Prepare headers
    final requestHeaders = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...?headers,
    };

    // Add auth header if required
    if (requiresAuth) {
      final authHeaders = authService.getAuthHeaders();
      requestHeaders.addAll(authHeaders);
    }

    // Prepare request
    http.Response response;
    try {
      switch (method.toUpperCase()) {
        case 'GET':
          response = await http.get(uri, headers: requestHeaders);
          break;
        case 'POST':
          response = await http.post(
            uri,
            headers: requestHeaders,
            body: body != null ? jsonEncode(body) : null,
          );
          break;
        case 'PUT':
          response = await http.put(
            uri,
            headers: requestHeaders,
            body: body != null ? jsonEncode(body) : null,
          );
          break;
        case 'DELETE':
          response = await http.delete(uri, headers: requestHeaders);
          break;
        case 'PATCH':
          response = await http.patch(
            uri,
            headers: requestHeaders,
            body: body != null ? jsonEncode(body) : null,
          );
          break;
        default:
          throw Exception('Unsupported HTTP method: $method');
      }
    } catch (e) {
      throw ApiException(
        message: 'Network error: $e',
        statusCode: 0,
      );
    }

    // Handle response
    return _handleResponse(response);
  }

  Future<Map<String, dynamic>> _handleResponse(http.Response response) async {
    final responseBody = response.body;
    
    // Handle empty response
    if (responseBody.isEmpty) {
      if (response.statusCode >= 200 && response.statusCode < 300) {
        return {'success': true};
      } else {
        throw ApiException(
          message: 'Empty response',
          statusCode: response.statusCode,
        );
      }
    }

    // Parse JSON response
    final Map<String, dynamic> data;
    try {
      data = jsonDecode(responseBody);
    } catch (e) {
      throw ApiException(
        message: 'Invalid JSON response: $e',
        statusCode: response.statusCode,
      );
    }

    // Handle error status codes
    if (response.statusCode >= 400) {
      // Check for 401 Unauthorized (token expired)
      if (response.statusCode == 401) {
        final authService = AuthService();
        final refreshed = await authService.refreshToken();
        
        if (refreshed) {
          // Retry the original request with new token
          throw RetryRequestException();
        } else {
          await authService.logout();
          throw UnauthorizedException('Session expired. Please log in again.');
        }
      }

      // Extract error message
      final errorMessage = data['message'] ?? 
                          data['error'] ?? 
                          'Request failed with status ${response.statusCode}';
      
      throw ApiException(
        message: errorMessage,
        statusCode: response.statusCode,
        data: data,
      );
    }

    return data;
  }

  // ========== Public API Methods ==========

  // Auth endpoints
  Future<Map<String, dynamic>> login(String email, String password) async {
    return _makeRequest(
      method: 'POST',
      endpoint: '/auth/login',
      body: {'email': email, 'password': password},
      requiresAuth: false,
    );
  }

  Future<Map<String, dynamic>> register(String email, String password) async {
    return _makeRequest(
      method: 'POST',
      endpoint: '/auth/register',
      body: {'email': email, 'password': password},
      requiresAuth: false,
    );
  }

  Future<Map<String, dynamic>> logout() async {
    return _makeRequest(
      method: 'POST',
      endpoint: '/auth/logout',
    );
  }

  Future<Map<String, dynamic>> refreshToken() async {
    return _makeRequest(
      method: 'POST',
      endpoint: '/auth/refresh',
      requiresAuth: false,
    );
  }

  // Device endpoints
  Future<List<dynamic>> getDevices() async {
    final response = await _makeRequest(
      method: 'GET',
      endpoint: '/devices',
    );
    return List<dynamic>.from(response['devices'] ?? response['data'] ?? []);
  }

  Future<Map<String, dynamic>> getDevice(String deviceId) async {
    return _makeRequest(
      method: 'GET',
      endpoint: '/devices/$deviceId',
    );
  }

  Future<Map<String, dynamic>> createDevice(Map<String, dynamic> deviceData) async {
    return _makeRequest(
      method: 'POST',
      endpoint: '/devices',
      body: deviceData,
    );
  }

  Future<Map<String, dynamic>> updateDevice(
    String deviceId,
    Map<String, dynamic> updates,
  ) async {
    return _makeRequest(
      method: 'PUT',
      endpoint: '/devices/$deviceId',
      body: updates,
    );
  }

  Future<void> deleteDevice(String deviceId) async {
    await _makeRequest(
      method: 'DELETE',
      endpoint: '/devices/$deviceId',
    );
  }

  Future<void> sendHeartbeat(String deviceId) async {
    await _makeRequest(
      method: 'POST',
      endpoint: '/devices/$deviceId/heartbeat',
    );
  }

  // Telemetry endpoints
  Future<List<dynamic>> getDeviceTelemetry(
    String deviceId, {
    DateTime? startDate,
    DateTime? endDate,
    int? limit,
    int? offset,
  }) async {
    final queryParams = <String, String>{};
    if (startDate != null) {
      queryParams['start_date'] = startDate.toIso8601String();
    }
    if (endDate != null) {
      queryParams['end_date'] = endDate.toIso8601String();
    }
    if (limit != null) {
      queryParams['limit'] = limit.toString();
    }
    if (offset != null) {
      queryParams['offset'] = offset.toString();
    }

    final queryString = Uri(queryParameters: queryParams).query;
    final endpoint = queryString.isNotEmpty
        ? '/devices/$deviceId/telemetry?$queryString'
        : '/devices/$deviceId/telemetry';

    final response = await _makeRequest(
      method: 'GET',
      endpoint: endpoint,
    );
    return List<dynamic>.from(response['telemetry'] ?? response['data'] ?? []);
  }

  Future<void> sendTelemetry(List<Map<String, dynamic>> telemetryData) async {
    await _makeRequest(
      method: 'POST',
      endpoint: '/telemetry/bulk',
      body: {'data': telemetryData},
    );
  }

  // Alerts endpoints
  Future<List<dynamic>> getAlerts({
    String? severity,
    bool? unreadOnly,
    int? limit,
  }) async {
    final queryParams = <String, String>{};
    if (severity != null) {
      queryParams['severity'] = severity;
    }
    if (unreadOnly != null) {
      queryParams['unread_only'] = unreadOnly.toString();
    }
    if (limit != null) {
      queryParams['limit'] = limit.toString();
    }

    final queryString = Uri(queryParameters: queryParams).query;
    final endpoint = queryString.isNotEmpty
        ? '/alerts?$queryString'
        : '/alerts';

    final response = await _makeRequest(
      method: 'GET',
      endpoint: endpoint,
    );
    return List<dynamic>.from(response['alerts'] ?? response['data'] ?? []);
  }

  Future<void> markAlertAsRead(String alertId) async {
    await _makeRequest(
      method: 'PUT',
      endpoint: '/alerts/$alertId/read',
    );
  }

  Future<void> markAlertAsDismissed(String alertId) async {
    await _makeRequest(
      method: 'PUT',
      endpoint: '/alerts/$alertId/dismiss',
    );
  }

  // Reports endpoints
  Future<List<dynamic>> getWeeklyReports({
    DateTime? startDate,
    DateTime? endDate,
  }) async {
    final queryParams = <String, String>{};
    if (startDate != null) {
      queryParams['start_date'] = startDate.toIso8601String();
    }
    if (endDate != null) {
      queryParams['end_date'] = endDate.toIso8601String();
    }

    final queryString = Uri(queryParameters: queryParams).query;
    final endpoint = queryString.isNotEmpty
        ? '/reports/weekly?$queryString'
        : '/reports/weekly';

    final response = await _makeRequest(
      method: 'GET',
      endpoint: endpoint,
    );
    return List<dynamic>.from(response['reports'] ?? response['data'] ?? []);
  }

  Future<Map<String, dynamic>> getReport(String reportId) async {
    return _makeRequest(
      method: 'GET',
      endpoint: '/reports/$reportId',
    );
  }

  // Settings endpoints
  Future<Map<String, dynamic>> getUserSettings() async {
    return _makeRequest(
      method: 'GET',
      endpoint: '/settings',
    );
  }

  Future<Map<String, dynamic>> updateUserSettings(
    Map<String, dynamic> settings,
  ) async {
    return _makeRequest(
      method: 'PUT',
      endpoint: '/settings',
      body: settings,
    );
  }

  // Push notifications
  Future<void> registerPushToken(String token) async {
    await _makeRequest(
      method: 'POST',
      endpoint: '/push/register',
      body: {'token': token},
    );
  }

  Future<void> unregisterPushToken(String token) async {
    await _makeRequest(
      method: 'POST',
      endpoint: '/push/unregister',
      body: {'token': token},
    );
  }

  // Health check
  Future<Map<String, dynamic>> healthCheck() async {
    return _makeRequest(
      method: 'GET',
      endpoint: '/health',
      requiresAuth: false,
    );
  }

  // Retry mechanism for failed requests
  Future<Map<String, dynamic>> retryRequest({
    required String method,
    required String endpoint,
    Map<String, dynamic>? body,
    Map<String, String>? headers,
    bool requiresAuth = true,
  }) async {
    return _makeRequest(
      method: method,
      endpoint: endpoint,
      body: body,
      headers: headers,
      requiresAuth: requiresAuth,
    );
  }
}

class ApiException implements Exception {
  final String message;
  final int statusCode;
  final Map<String, dynamic>? data;

  ApiException({
    required this.message,
    required this.statusCode,
    this.data,
  });

  @override
  String toString() => 'ApiException: $message (Status: $statusCode)';
}

class UnauthorizedException implements Exception {
  final String message;

  UnauthorizedException(this.message);

  @override
  String toString() => 'UnauthorizedException: $message';
}

class RetryRequestException implements Exception {
  @override
  String toString() => 'RetryRequestException: Request should be retried';
}