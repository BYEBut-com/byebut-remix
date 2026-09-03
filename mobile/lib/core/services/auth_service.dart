import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

class AuthService extends ChangeNotifier {
  static final AuthService _instance = AuthService._internal();
  factory AuthService() => _instance;
  AuthService._internal();

  static const String _storageKey = 'byebut_auth';
  static const String _tokenKey = 'auth_token';
  static const String _userKey = 'user_data';
  static const String _refreshTokenKey = 'refresh_token';

  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  String? _token;
  Map<String, dynamic>? _user;
  String? _refreshToken;
  bool _isAuthenticated = false;

  String? get token => _token;
  Map<String, dynamic>? get user => _user;
  bool get isAuthenticated => _isAuthenticated;

  static Future<void> init() async {
    await _instance._loadStoredAuth();
  }

  Future<void> _loadStoredAuth() async {
    try {
      final token = await _storage.read(key: _tokenKey);
      final userData = await _storage.read(key: _userKey);
      final refreshToken = await _storage.read(key: _refreshTokenKey);

      if (token != null && userData != null) {
        _token = token;
        _user = jsonDecode(userData);
        _refreshToken = refreshToken;
        _isAuthenticated = true;
        notifyListeners();
      }
    } catch (e) {
      print('Error loading stored auth: $e');
      await _clearAuth();
    }
  }

  Future<bool> login({
    required String email,
    required String password,
  }) async {
    try {
      // Call your backend API
      final response = await http.post(
        Uri.parse('${_getApiBaseUrl()}/auth/login'),
        headers: {
          'Content-Type': 'application/json',
        },
        body: jsonEncode({
          'email': email,
          'password': password,
        }),
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        
        _token = data['token'];
        _user = data['user'];
        _refreshToken = data['refreshToken'];
        _isAuthenticated = true;

        // Store auth data
        await _storage.write(key: _tokenKey, value: _token);
        await _storage.write(key: _userKey, value: jsonEncode(_user));
        if (_refreshToken != null) {
          await _storage.write(key: _refreshTokenKey, value: _refreshToken);
        }

        notifyListeners();
        return true;
      } else {
        throw Exception('Login failed: ${response.statusCode}');
      }
    } catch (e) {
      print('Login error: $e');
      return false;
    }
  }

  Future<bool> register({
    required String email,
    required String password,
    required String confirmPassword,
  }) async {
    try {
      // Validate passwords match
      if (password != confirmPassword) {
        throw Exception('Las contraseñas no coinciden');
      }

      // Call your backend API
      final response = await http.post(
        Uri.parse('${_getApiBaseUrl()}/auth/register'),
        headers: {
          'Content-Type': 'application/json',
        },
        body: jsonEncode({
          'email': email,
          'password': password,
        }),
      );

      if (response.statusCode == 201 || response.statusCode == 200) {
        final data = jsonDecode(response.body);
        
        _token = data['token'];
        _user = data['user'];
        _isAuthenticated = true;

        // Store auth data
        await _storage.write(key: _tokenKey, value: _token);
        await _storage.write(key: _userKey, value: jsonEncode(_user));

        notifyListeners();
        return true;
      } else {
        final errorData = jsonDecode(response.body);
        throw Exception(errorData['message'] ?? 'Registration failed');
      }
    } catch (e) {
      print('Registration error: $e');
      rethrow;
    }
  }

  Future<bool> refreshToken() async {
    try {
      if (_refreshToken == null) {
        throw Exception('No refresh token available');
      }

      final response = await http.post(
        Uri.parse('${_getApiBaseUrl()}/auth/refresh'),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer $_refreshToken',
        },
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        
        _token = data['token'];
        _refreshToken = data['refreshToken'];

        // Update stored tokens
        await _storage.write(key: _tokenKey, value: _token);
        if (_refreshToken != null) {
          await _storage.write(key: _refreshTokenKey, value: _refreshToken);
        }

        notifyListeners();
        return true;
      } else {
        await logout();
        return false;
      }
    } catch (e) {
      print('Token refresh error: $e');
      return false;
    }
  }

  Future<void> logout() async {
    try {
      // Call logout endpoint if token exists
      if (_token != null) {
        await http.post(
          Uri.parse('${_getApiBaseUrl()}/auth/logout'),
          headers: {
            'Authorization': 'Bearer $_token',
          },
        );
      }
    } catch (e) {
      print('Logout API error: $e');
    } finally {
      await _clearAuth();
    }
  }

  Future<void> _clearAuth() async {
    await _storage.delete(key: _tokenKey);
    await _storage.delete(key: _userKey);
    await _storage.delete(key: _refreshTokenKey);
    
    _token = null;
    _user = null;
    _refreshToken = null;
    _isAuthenticated = false;
    
    notifyListeners();
  }

  Future<void> updateUserData(Map<String, dynamic> newData) async {
    if (_user != null) {
      _user = {..._user!, ...newData};
      await _storage.write(key: _userKey, value: jsonEncode(_user));
      notifyListeners();
    }
  }

  String? getUserId() {
    return _user?['id']?.toString();
  }

  String? getUserEmail() {
    return _user?['email'];
  }

  String? getUserName() {
    return _user?['name'] ?? _user?['email']?.split('@').first;
  }

  Map<String, String> getAuthHeaders() {
    if (_token == null) {
      return {};
    }
    return {
      'Authorization': 'Bearer $_token',
      'Content-Type': 'application/json',
    };
  }

  String _getApiBaseUrl() {
    const baseUrl = String.fromEnvironment('API_BASE_URL',
        defaultValue: 'http://localhost:3002/api');
    return baseUrl;
  }

  Future<bool> validateCurrentToken() async {
    if (_token == null) return false;

    try {
      final response = await http.get(
        Uri.parse('${_getApiBaseUrl()}/auth/validate'),
        headers: getAuthHeaders(),
      );

      return response.statusCode == 200;
    } catch (e) {
      print('Token validation error: $e');
      return false;
    }
  }

  Future<void> resetPassword(String email) async {
    try {
      final response = await http.post(
        Uri.parse('${_getApiBaseUrl()}/auth/reset-password'),
        headers: {
          'Content-Type': 'application/json',
        },
        body: jsonEncode({'email': email}),
      );

      if (response.statusCode != 200) {
        throw Exception('Password reset request failed');
      }
    } catch (e) {
      print('Password reset error: $e');
      rethrow;
    }
  }
}