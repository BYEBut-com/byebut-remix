import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:dio/dio.dart';
import '../services/api_service.dart';

class AuthProvider with ChangeNotifier {
  final storage = const FlutterSecureStorage();
  final ApiService apiService = ApiService();

  String? _userId;
  String? _email;
  String? _userJwt;
  bool _isLoading = false;
  String? _error;

  String? get userId => _userId;
  String? get email => _email;
  String? get userJwt => _userJwt;
  bool get isLoading => _isLoading;
  String? get error => _error;
  bool get isAuthenticated => _userJwt != null;

  // Load auth from secure storage
  Future<void> loadAuth() async {
    _userJwt = await storage.read(key: 'user_jwt');
    _userId = await storage.read(key: 'user_id');
    _email = await storage.read(key: 'user_email');
    notifyListeners();
  }

  Future<void> login(String email, String password) async {
    _isLoading = true;
    _error = null;
    notifyListeners();

    try {
      final response = await apiService.post('/api/v1/auth/login', data: {
        'email': email,
        'password': password,
      });

      final data = response.data;
      _userId = data['user_id'];
      _email = data['email'];
      _userJwt = data['jwt_token'];

      // Save to secure storage
      await storage.write(key: 'user_jwt', value: _userJwt!);
      await storage.write(key: 'user_id', value: _userId!);
      await storage.write(key: 'user_email', value: _email!);
    } on DioException catch (e) {
      _error = e.response?.data['error'] ?? 'Login failed';
    } catch (e) {
      _error = 'An unexpected error occurred';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> signup(String email, String password, String name) async {
    _isLoading = true;
    _error = null;
    notifyListeners();

    try {
      final response = await apiService.post('/api/v1/auth/signup', data: {
        'email': email,
        'password': password,
        'name': name,
      });

      final data = response.data;
      _userId = data['user_id'];
      _email = data['email'];
      _userJwt = data['jwt_token'];

      // Save to secure storage
      await storage.write(key: 'user_jwt', value: _userJwt!);
      await storage.write(key: 'user_id', value: _userId!);
      await storage.write(key: 'user_email', value: _email!);
    } on DioException catch (e) {
      _error = e.response?.data['error'] ?? 'Signup failed';
    } catch (e) {
      _error = 'An unexpected error occurred';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> logout() async {
    _userId = null;
    _email = null;
    _userJwt = null;
    _error = null;

    await storage.delete(key: 'user_jwt');
    await storage.delete(key: 'user_id');
    await storage.delete(key: 'user_email');

    notifyListeners();
  }
}
