import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../providers/auth_provider.dart';
import '../../services/api_service.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({Key? key}) : super(key: key);

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  late ApiService apiService;
  Map<String, dynamic>? summary;
  bool isLoading = true;
  String? error;

  @override
  void initState() {
    super.initState();
    apiService = ApiService();
    _loadDashboard();
  }

  Future<void> _loadDashboard() async {
    try {
      final response = await apiService.get('/api/v1/dashboard/summary');
      setState(() {
        summary = response.data;
        isLoading = false;
      });
    } catch (e) {
      setState(() {
        error = 'Error al cargar dashboard';
        isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Dashboard'),
        actions: [
          PopupMenuButton(
            itemBuilder: (context) => [
              PopupMenuItem(
                child: const Text('Perfil'),
                onTap: () {},
              ),
              PopupMenuItem(
                child: const Text('Salir'),
                onTap: () {
                  context.read<AuthProvider>().logout();
                  Navigator.of(context).pushReplacementNamed('/login');
                },
              ),
            ],
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _loadDashboard,
        child: isLoading
            ? const Center(child: CircularProgressIndicator())
            : error != null
                ? Center(
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(error!),
                        const SizedBox(height: 16),
                        ElevatedButton(
                          onPressed: _loadDashboard,
                          child: const Text('Reintentar'),
                        ),
                      ],
                    ),
                  )
                : SingleChildScrollView(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      children: [
                        // Greeting
                        Text(
                          'Bienvenido, ${context.read<AuthProvider>().email}',
                          style: Theme.of(context).textTheme.titleLarge,
                        ),
                        const SizedBox(height: 24),

                        // Summary cards
                        _buildSummaryCard(
                          title: 'Hijos',
                          value: summary?['children_count'] ?? 0,
                          icon: Icons.people,
                          color: Colors.blue,
                        ),
                        const SizedBox(height: 16),
                        _buildSummaryCard(
                          title: 'Dispositivos en línea',
                          value: summary?['devices_online'] ?? 0,
                          icon: Icons.devices,
                          color: Colors.green,
                        ),
                        const SizedBox(height: 16),
                        _buildSummaryCard(
                          title: 'Alertas pendientes',
                          value: summary?['alerts_pending'] ?? 0,
                          icon: Icons.notifications,
                          color: Colors.red,
                        ),
                      ],
                    ),
                  ),
      ),
    );
  }

  Widget _buildSummaryCard({
    required String title,
    required dynamic value,
    required IconData icon,
    required Color color,
  }) {
    return Card(
      elevation: 2,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            Icon(icon, size: 40, color: color),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: Theme.of(context).textTheme.bodySmall),
                  const SizedBox(height: 4),
                  Text(
                    value.toString(),
                    style: Theme.of(context).textTheme.displaySmall,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
