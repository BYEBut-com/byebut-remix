import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

const String apiBaseUrl = 'http://10.0.2.2:3002'; // Android emulator
// Para iOS simulator: 'http://localhost:3002'
// Para producción: 'https://api.byebut.com'

class ApiService {
  late Dio dio;
  final storage = const FlutterSecureStorage();

  ApiService() {
    dio = Dio(BaseOptions(
      baseUrl: apiBaseUrl,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 10),
      contentType: 'application/json',
    ));

    // Agregar interceptor de auth
    dio.interceptors.add(_AuthInterceptor(storage));

    // Agregar logger (solo en dev)
    // dio.interceptors.add(PrettyDioLogger());
  }

  Future<Response> get(String path) => dio.get(path);
  Future<Response> post(String path, {dynamic data}) =>
      dio.post(path, data: data);
  Future<Response> put(String path, {dynamic data}) =>
      dio.put(path, data: data);
  Future<Response> delete(String path) => dio.delete(path);
}

class _AuthInterceptor extends Interceptor {
  final FlutterSecureStorage storage;

  _AuthInterceptor(this.storage);

  @override
  void onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    final token = await storage.read(key: 'user_jwt');
    if (token != null) {
      options.headers['Authorization'] = 'Bearer $token';
    }
    handler.next(options);
  }

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    if (err.response?.statusCode == 401) {
      // Token expirado - logout
      storage.delete(key: 'user_jwt');
      // TODO: Redirigir a login (usar context desde provider)
    }
    handler.next(err);
  }
}
