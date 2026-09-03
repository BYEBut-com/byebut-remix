import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

class DeviceCard extends StatelessWidget {
  final Map<String, dynamic> device;
  final VoidCallback onTap;
  final VoidCallback? onLongPress;

  const DeviceCard({
    super.key,
    required this.device,
    required this.onTap,
    this.onLongPress,
  });

  String _getDeviceTypeIcon(String? type) {
    switch (type?.toLowerCase()) {
      case 'phone':
        return '📱';
      case 'tablet':
        return '📱'; // Tablet icon
      case 'computer':
        return '💻';
      case 'smart_tv':
        return '📺';
      case 'console':
        return '🎮';
      default:
        return '📱';
    }
  }

  String _getDeviceTypeLabel(String? type) {
    switch (type?.toLowerCase()) {
      case 'phone':
        return 'Teléfono';
      case 'tablet':
        return 'Tablet';
      case 'computer':
        return 'Computadora';
      case 'smart_tv':
        return 'Smart TV';
      case 'console':
        return 'Consola';
      default:
        return 'Dispositivo';
    }
  }

  Color _getStatusColor(bool isOnline) {
    return isOnline ? Colors.green : Colors.grey;
  }

  String _getStatusLabel(bool isOnline) {
    return isOnline ? 'En línea' : 'Sin conexión';
  }

  String _formatDate(String? dateString) {
    if (dateString == null || dateString.isEmpty) {
      return 'Nunca';
    }
    
    try {
      final date = DateTime.parse(dateString);
      final now = DateTime.now();
      final difference = now.difference(date);
      
      if (difference.inSeconds < 60) {
        return 'Hace ${difference.inSeconds} segundos';
      } else if (difference.inMinutes < 60) {
        return 'Hace ${difference.inMinutes} minutos';
      } else if (difference.inHours < 24) {
        return 'Hace ${difference.inHours} horas';
      } else if (difference.inDays < 7) {
        return 'Hace ${difference.inDays} días';
      } else {
        return DateFormat('dd/MM/yy').format(date);
      }
    } catch (e) {
      return 'Fecha inválida';
    }
  }

  bool _getIsOnline() {
    final lastHeartbeat = device['last_heartbeat_at'] ?? device['last_seen'];
    if (lastHeartbeat == null) return false;
    
    try {
      final lastSeen = DateTime.parse(lastHeartbeat);
      final difference = DateTime.now().difference(lastSeen);
      return difference.inMinutes < 5; // Consider online if last heartbeat < 5 min
    } catch (e) {
      return false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final isOnline = _getIsOnline();
    final deviceName = device['name'] ?? device['device_id']?.toString().substring(0, 8) ?? 'Dispositivo';
    final deviceType = device['device_type'] ?? 'unknown';
    final lastHeartbeat = device['last_heartbeat_at'] ?? device['last_seen'];
    final storageMode = device['storage_mode'] ?? 'cloud';

    return Card(
      child: InkWell(
        onTap: onTap,
        onLongPress: onLongPress,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Header row
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      Text(
                        _getDeviceTypeIcon(deviceType),
                        style: const TextStyle(fontSize: 24),
                      ),
                      const SizedBox(width: 12),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            deviceName,
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          Text(
                            _getDeviceTypeLabel(deviceType),
                            style: TextStyle(
                              fontSize: 14,
                              color: Colors.grey[600],
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                  
                  // Status indicator
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: _getStatusColor(isOnline).withOpacity(0.1),
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(
                        color: _getStatusColor(isOnline).withOpacity(0.3),
                      ),
                    ),
                    child: Row(
                      children: [
                        Container(
                          width: 8,
                          height: 8,
                          decoration: BoxDecoration(
                            color: _getStatusColor(isOnline),
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 6),
                        Text(
                          _getStatusLabel(isOnline),
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w500,
                            color: _getStatusColor(isOnline),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              
              const SizedBox(height: 16),
              
              // Details row
              Row(
                children: [
                  // Last heartbeat
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Última conexión',
                          style: TextStyle(
                            fontSize: 12,
                            color: Colors.grey[500],
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          _formatDate(lastHeartbeat),
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ],
                    ),
                  ),
                  
                  // Storage mode
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Modo de almacenamiento',
                          style: TextStyle(
                            fontSize: 12,
                            color: Colors.grey[500],
                          ),
                        ),
                        const SizedBox(height: 4),
                        Row(
                          children: [
                            Icon(
                              _getStorageModeIcon(storageMode),
                              size: 16,
                              color: _getStorageModeColor(storageMode),
                            ),
                            const SizedBox(width: 4),
                            Text(
                              _getStorageModeLabel(storageMode),
                              style: TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w500,
                                color: _getStorageModeColor(storageMode),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              
              const SizedBox(height: 12),
              
              // Metadata if available
              if (device['metadata'] != null && device['metadata'] is Map)
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.grey[50],
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Información adicional',
                        style: TextStyle(
                          fontSize: 12,
                          color: Colors.grey[600],
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                      const SizedBox(height: 8),
                      _buildMetadataList(device['metadata'] as Map<String, dynamic>),
                    ],
                  ),
                ),
              
              // Quick actions
              const SizedBox(height: 16),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  TextButton.icon(
                    onPressed: () {
                      // TODO: Show device details
                    },
                    icon: const Icon(Icons.info_outline, size: 16),
                    label: const Text('Detalles'),
                  ),
                  TextButton.icon(
                    onPressed: () {
                      // TODO: Show usage stats
                    },
                    icon: const Icon(Icons.timeline, size: 16),
                    label: const Text('Uso'),
                  ),
                  TextButton.icon(
                    onPressed: () {
                      // TODO: Configure device
                    },
                    icon: const Icon(Icons.settings, size: 16),
                    label: const Text('Configurar'),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildMetadataList(Map<String, dynamic> metadata) {
    final entries = metadata.entries.take(3).toList(); // Show only first 3 entries
    
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: entries.map((entry) {
        return Padding(
          padding: const EdgeInsets.only(bottom: 4),
          child: Row(
            children: [
              Text(
                '${entry.key}: ',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                ),
              ),
              Expanded(
                child: Text(
                  entry.value.toString(),
                  style: TextStyle(
                    fontSize: 12,
                    color: Colors.grey[700],
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
        );
      }).toList(),
    );
  }

  IconData _getStorageModeIcon(String mode) {
    switch (mode.toLowerCase()) {
      case 'local':
        return Icons.storage;
      case 'cloud':
        return Icons.cloud;
      case 'hybrid':
        return Icons.cloud_sync;
      default:
        return Icons.storage;
    }
  }

  Color _getStorageModeColor(String mode) {
    switch (mode.toLowerCase()) {
      case 'local':
        return Colors.orange;
      case 'cloud':
        return Colors.blue;
      case 'hybrid':
        return Colors.purple;
      default:
        return Colors.grey;
    }
  }

  String _getStorageModeLabel(String mode) {
    switch (mode.toLowerCase()) {
      case 'local':
        return 'Local';
      case 'cloud':
        return 'Nube';
      case 'hybrid':
        return 'Híbrido';
      default:
        return 'Desconocido';
    }
  }
}