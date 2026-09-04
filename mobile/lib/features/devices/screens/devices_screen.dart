import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../core/services/local_storage_service.dart';
import '../../../widgets/device_card.dart';

class DevicesScreen extends StatefulWidget {
  const DevicesScreen({super.key});

  @override
  State<DevicesScreen> createState() => _DevicesScreenState();
}

class _DevicesScreenState extends State<DevicesScreen> {
  List<Map<String, dynamic>> _devices = [];
  bool _isLoading = true;
  bool _isRefreshing = false;

  @override
  void initState() {
    super.initState();
    _loadDevices();
  }

  Future<void> _loadDevices({bool silent = false}) async {
    if (!silent) {
      setState(() => _isLoading = true);
    } else {
      setState(() => _isRefreshing = true);
    }

    try {
      // TODO: Fetch devices from API
      await Future.delayed(const Duration(seconds: 1)); // Simulate API call
      
      // For now, use local storage data
      final devices = LocalStorageService.getDevices();
      
      setState(() {
        _devices = devices;
      });
    } catch (e) {
      print('Error loading devices: $e');
      // Show error snackbar
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: const Text('Error al cargar dispositivos'),
            backgroundColor: Colors.red,
          ),
        );
      }
    } finally {
      setState(() {
        _isLoading = false;
        _isRefreshing = false;
      });
    }
  }

  void _addNewDevice() {
    // TODO: Implement device add flow
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (context) => Container(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Agregar Dispositivo',
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 16),
            
            // Device type selection
            Text(
              'Selecciona el tipo de dispositivo:',
              style: TextStyle(
                fontSize: 16,
                color: Colors.grey[700],
              ),
            ),
            const SizedBox(height: 16),
            
            Wrap(
              spacing: 12,
              runSpacing: 12,
              children: [
                _buildDeviceTypeOption(
                  icon: Icons.phone_android,
                  label: 'Teléfono',
                  type: 'phone',
                ),
                _buildDeviceTypeOption(
                  icon: Icons.tablet,
                  label: 'Tablet',
                  type: 'tablet',
                ),
                _buildDeviceTypeOption(
                  icon: Icons.computer,
                  label: 'Computadora',
                  type: 'computer',
                ),
                _buildDeviceTypeOption(
                  icon: Icons.tv,
                  label: 'Smart TV',
                  type: 'smart_tv',
                ),
                _buildDeviceTypeOption(
                  icon: Icons.gamepad,
                  label: 'Consola',
                  type: 'console',
                ),
              ],
            ),
            
            const SizedBox(height: 24),
            
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () {
                  Navigator.pop(context);
                  // TODO: Navigate to QR scanner or manual entry
                },
                child: const Text('Continuar'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildDeviceTypeOption({
    required IconData icon,
    required String label,
    required String type,
  }) {
    return SizedBox(
      width: 100,
      child: Card(
        child: InkWell(
          onTap: () {
            // TODO: Handle device type selection
          },
          borderRadius: BorderRadius.circular(12),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              children: [
                Icon(icon, size: 32),
                const SizedBox(height: 8),
                Text(
                  label,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 12),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _showDeviceOptions(BuildContext context, Map<String, dynamic> device) {
    showModalBottomSheet(
      context: context,
      builder: (context) => Container(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.edit),
              title: const Text('Editar dispositivo'),
              onTap: () {
                Navigator.pop(context);
                // TODO: Navigate to edit screen
              },
            ),
            ListTile(
              leading: const Icon(Icons.qr_code),
              title: const Text('Mostrar código QR'),
              onTap: () {
                Navigator.pop(context);
                // TODO: Show QR code
              },
            ),
            ListTile(
              leading: const Icon(Icons.refresh),
              title: const Text('Forzar sincronización'),
              onTap: () {
                Navigator.pop(context);
                // TODO: Force sync
              },
            ),
            const Divider(),
            ListTile(
              leading: Icon(Icons.delete, color: Colors.red[700]),
              title: Text(
                'Eliminar dispositivo',
                style: TextStyle(color: Colors.red[700]),
              ),
              onTap: () {
                Navigator.pop(context);
                _confirmDeleteDevice(device);
              },
            ),
          ],
        ),
      ),
    );
  }

  void _confirmDeleteDevice(Map<String, dynamic> device) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Eliminar dispositivo'),
        content: Text(
          '¿Estás seguro de que quieres eliminar "${device['name'] ?? 'Dispositivo'}"? Esta acción no se puede deshacer.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancelar'),
          ),
          TextButton(
            onPressed: () {
              Navigator.pop(context);
              _deleteDevice(device);
            },
            child: const Text(
              'Eliminar',
              style: TextStyle(color: Colors.red),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _deleteDevice(Map<String, dynamic> device) async {
    try {
      // TODO: Delete from API
      await Future.delayed(const Duration(milliseconds: 500));
      
      // Remove from local storage
      final deviceId = device['id']?.toString() ?? device['device_id'];
      if (deviceId != null) {
        await LocalStorageService.deleteDevice(deviceId);
        await _loadDevices(silent: true);
      }
      
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Dispositivo eliminado'),
            backgroundColor: Colors.green,
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: const Text('Error al eliminar dispositivo'),
            backgroundColor: Colors.red,
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Dispositivos'),
        actions: [
          IconButton(
            icon: const Icon(Icons.add),
            onPressed: _addNewDevice,
            tooltip: 'Agregar dispositivo',
          ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: () => _loadDevices(silent: true),
              child: _devices.isEmpty
                  ? _buildEmptyState()
                  : ListView.separated(
                      padding: const EdgeInsets.all(16),
                      itemCount: _devices.length,
                      separatorBuilder: (context, index) => const SizedBox(height: 12),
                      itemBuilder: (context, index) {
                        final device = _devices[index];
                        return DeviceCard(
                          device: device,
                          onTap: () {
                            final deviceId = device['id']?.toString() ?? device['device_id'];
                            if (deviceId != null) {
                              context.go('/devices/$deviceId');
                            }
                          },
                          onLongPress: () => _showDeviceOptions(context, device),
                        );
                      },
                    ),
            ),
      floatingActionButton: _devices.isNotEmpty
          ? FloatingActionButton(
              onPressed: _addNewDevice,
              child: const Icon(Icons.add),
            )
          : null,
    );
  }

  Widget _buildEmptyState() {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(32),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(
            Icons.devices,
            size: 120,
            color: Colors.grey[300],
          ),
          const SizedBox(height: 24),
          Text(
            'No hay dispositivos registrados',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
              color: Colors.grey[600],
            ),
          ),
          const SizedBox(height: 16),
          Text(
            'Agrega dispositivos para comenzar a monitorear el tiempo de pantalla y la actividad digital.',
            textAlign: TextAlign.center,
            style: TextStyle(
              color: Colors.grey[500],
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 32),
          SizedBox(
            width: 200,
            child: ElevatedButton(
              onPressed: _addNewDevice,
              child: const Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(Icons.add),
                  SizedBox(width: 8),
                  Text('Agregar dispositivo'),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          TextButton(
            onPressed: () {
              // TODO: Show help/tutorial
            },
            child: const Text('¿Cómo funciona?'),
          ),
        ],
      ),
    );
  }
}