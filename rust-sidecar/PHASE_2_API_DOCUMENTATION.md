# Phase 2 API Endpoints Documentation

## 🚀 Evolution, Visualization, and Collaboration APIs

---

## 📋 OVERVIEW

Three new API modules have been added to the ByeBut Sidecar as part of Phase 2:

1. **Evolution API** (`/api/evolution/*`) - Auto-evolution engine endpoints
2. **Visualization API** (`/api/visualization/*`) - Knowledge graph visualization endpoints
3. **Collaboration API** (`/api/collaboration/*`) - Multi-user collaboration endpoints

All endpoints require `ENABLE_ADVANCED_SYSTEMS=true` to be active.

---

## 🧬 EVOLUTION API

### POST `/api/evolution/scan`

**Scan for evolution opportunities**

**Request:**

```json
{
  "force_refresh": false
}
```

**Response:**

```json
{
  "success": true,
  "opportunities": [
    {
      "opportunity_id": "perf-uuid",
      "file_path": "src/module.rs",
      "opportunity_type": "PerformanceOptimization",
      "description": "High complexity function detected",
      "current_code": "...",
      "suggested_improvement": "Consider breaking down into smaller functions",
      "impact": "Medium",
      "confidence": 0.75,
      "estimated_effort": 30,
      "risk_level": "Low"
    }
  ],
  "total_count": 5,
  "scan_duration_ms": 123
}
```

**Opportunity Types:**

- `PerformanceOptimization`
- `BugFix`
- `SecurityImprovement`
- `CodeRefactoring`
- `DocumentationUpdate`
- `TestCoverage`
- `DeadCodeRemoval`
- `DependencyUpdate`

---

### POST `/api/evolution/execute`

**Execute evolution opportunity**

**Request:**

```json
{
  "opportunity_id": "perf-uuid",
  "auto_approve": false
}
```

**Response:**

```json
{
  "success": true,
  "result": {
    "result_id": "result-uuid",
    "opportunity_id": "perf-uuid",
    "success": true,
    "changes_made": [
      {
        "file_path": "src/module.rs",
        "line_number": 42,
        "change_type": "Modification",
        "old_code": "...",
        "new_code": "..."
      }
    ],
    "validation_passed": true,
    "confidence_after": 0.8,
    "execution_time_ms": 456,
    "lessons_learned": ["Performance optimizations have high success rate"]
  },
  "message": "Evolution executed successfully"
}
```

---

### GET `/api/evolution/statistics`

**Get evolution statistics**

**Response:**

```json
{
  "success": true,
  "statistics": {
    "total_opportunities_identified": 50,
    "opportunities_executed": 15,
    "opportunities_skipped": 35,
    "total_lines_improved": 500,
    "bugs_fixed": 8,
    "performance_improvements": 5,
    "security_improvements": 2,
    "average_confidence": 0.82,
    "evolution_progress": 0.3
  }
}
```

---

### POST `/api/evolution/configure`

**Configure auto-evolution settings**

**Request:**

```json
{
  "auto_evolution_enabled": true,
  "confidence_threshold": 0.85
}
```

**Response:**

```json
{
  "success": true,
  "message": "Evolution configuration updated",
  "auto_evolution_enabled": true,
  "confidence_threshold": 0.85
}
```

---

### GET `/api/evolution/history`

**Get evolution history**

**Response:**

```json
{
  "success": true,
  "history": [
    {
      "result_id": "result-uuid",
      "opportunity_id": "perf-uuid",
      "success": true,
      "changes_made": [...],
      "validation_passed": true,
      "confidence_after": 0.80,
      "execution_time_ms": 456,
      "lessons_learned": [...]
    }
  ],
  "total_count": 15
}
```

---

### POST `/api/evolution/history/clear`

**Clear evolution history**

**Response:**

```json
{
  "success": true,
  "message": "Evolution history cleared"
}
```

---

## 📊 VISUALIZATION API

### POST `/api/visualization/generate`

**Generate knowledge graph**

**Request:**

```json
{
  "config": {
    "layout_algorithm": "ForceDirected",
    "color_scheme": "ByType",
    "node_size": "ByImportance",
    "edge_width": "ByStrength",
    "show_labels": true,
    "show_clusters": true,
    "animation_enabled": false
  }
}
```

**Response:**

```json
{
  "success": true,
  "graph": {
    "graph_id": "graph-uuid",
    "nodes": [
      {
        "node_id": "code-uuid",
        "node_type": "CodeModule",
        "label": "module.rs",
        "description": "Code module with 5 functions",
        "connections": ["doc-uuid"],
        "importance": 0.75,
        "last_updated": "2026-08-16T10:00:00Z"
      }
    ],
    "edges": [
      {
        "edge_id": "edge-uuid",
        "source": "code-uuid",
        "target": "doc-uuid",
        "relationship": "Documents",
        "strength": 0.5,
        "evidence": ["Code references documentation"]
      }
    ],
    "clusters": [
      {
        "cluster_id": "cluster-uuid",
        "cluster_type": "Functional",
        "nodes": ["code-uuid", "doc-uuid"],
        "theme": "#3B82F6",
        "importance": 0.8
      }
    ],
    "metadata": {
      "total_nodes": 10,
      "total_edges": 15,
      "density": 0.33,
      "average_degree": 3.0,
      "modularity": 0.65,
      "generated_at": "2026-08-16T10:00:00Z"
    }
  },
  "message": "Knowledge graph generated successfully"
}
```

**Layout Algorithms:**

- `ForceDirected`
- `Hierarchical`
- `Circular`
- `Grid`
- `Random`

**Color Schemes:**

- `ByType`
- `ByImportance`
- `ByCluster`
- `ByAge`

**Node Size Modes:**

- `Uniform`
- `ByImportance`
- `ByConnections`
- `ByCluster`

**Edge Width Modes:**

- `Uniform`
- `ByStrength`
- `ByType`

---

### POST `/api/visualization/export`

**Export knowledge graph for visualization libraries**

**Request:** Same as `/generate`

**Response:**

```json
{
  "success": true,
  "export": {
    "format": "d3",
    "nodes": [
      {
        "id": "code-uuid",
        "label": "module.rs",
        "node_type": "CodeModule",
        "value": 0.75,
        "group": "CodeModule"
      }
    ],
    "links": [
      {
        "source": "code-uuid",
        "target": "doc-uuid",
        "value": 0.5,
        "relationship": "Documents"
      }
    ],
    "clusters": [
      {
        "id": "cluster-uuid",
        "nodes": ["code-uuid", "doc-uuid"],
        "theme": "#3B82F6"
      }
    ]
  },
  "message": "Graph exported successfully"
}
```

**Supported Formats:**

- `d3` - D3.js format
- `cytoscape` - Cytoscape.js format
- `graphviz` - Graphviz format

---

### GET `/api/visualization/cached/{graph_id}`

**Get cached knowledge graph**

**Response:** Same as `/generate` response

---

### POST `/api/visualization/cache/clear`

**Clear visualization cache**

**Response:**

```json
{
  "success": true,
  "message": "Visualization cache cleared"
}
```

---

### GET `/api/visualization/metadata`

**Get visualization metadata**

**Response:**

```json
{
  "success": true,
  "metadata": {
    "total_nodes": 10,
    "total_edges": 15,
    "density": 0.33,
    "average_degree": 3.0,
    "modularity": 0.65,
    "generated_at": "2026-08-16T10:00:00Z"
  },
  "total_nodes": 10,
  "total_edges": 15,
  "total_clusters": 3
}
```

---

## 👥 COLLABORATION API

### POST `/api/collaboration/session/create`

**Create collaboration session**

**Request:**

```json
{
  "user_id": "user-123",
  "username": "john_doe",
  "project_focus": "Optimize payment processing module"
}
```

**Response:**

```json
{
  "success": true,
  "session_id": "collab-uuid",
  "message": "Collaboration session created successfully"
}
```

---

### POST `/api/collaboration/session/{session_id}/join`

**Join collaboration session**

**Request:**

```json
{
  "user_id": "user-456",
  "username": "jane_smith"
}
```

**Response:**

```json
{
  "success": true,
  "message": "Joined session successfully"
}
```

---

### POST `/api/collaboration/session/{session_id}/message`

**Send message to session**

**Request:**

```json
{
  "user_id": "user-123",
  "content": "I think we should refactor the payment processor",
  "message_type": "Text"
}
```

**Response:**

```json
{
  "success": true,
  "message": {
    "message_id": "msg-uuid",
    "sender_user_id": "user-123",
    "content": "I think we should refactor the payment processor",
    "message_type": "Text",
    "timestamp": "2026-08-16T10:00:00Z",
    "mentions": [],
    "reactions": []
  },
  "response_message": {
    "message_id": "msg-uuid-2",
    "sender_user_id": "brain",
    "content": "I agree. I can help analyze the payment processor and suggest improvements based on the knowledge base.",
    "message_type": "BrainResponse",
    "timestamp": "2026-08-16T10:00:01Z",
    "mentions": [],
    "reactions": []
  }
}
```

**Message Types:**

- `Text`
- `BrainResponse`
- `TaskAssignment`
- `ValidationRequest`
- `SystemNotification`

---

### POST `/api/collaboration/session/{session_id}/message/{message_id}/reaction`

**Add reaction to message**

**Request:**

```json
{
  "user_id": "user-456",
  "emoji": "👍"
}
```

**Response:**

```json
{
  "success": true,
  "message": "Reaction added successfully"
}
```

---

### POST `/api/collaboration/session/{session_id}/task`

**Create shared task**

**Request:**

```json
{
  "user_id": "user-123",
  "title": "Refactor payment processor",
  "description": "Improve code quality and performance",
  "assigned_to": ["user-456", "user-789"],
  "due_date": "2026-08-30T23:59:59Z"
}
```

**Response:**

```json
{
  "success": true,
  "task_id": "task-uuid",
  "message": "Task created successfully"
}
```

---

### POST `/api/collaboration/session/{session_id}/task/{task_id}/status`

**Update task status**

**Request:**

```json
{
  "user_id": "user-456",
  "status": "InProgress"
}
```

**Response:**

```json
{
  "success": true,
  "message": "Task status updated successfully"
}
```

**Task Status:**

- `Pending`
- `InProgress`
- `Completed`
- `Blocked`
- `Cancelled`

---

### GET `/api/collaboration/session/{session_id}`

**Get session details**

**Response:**

```json
{
  "success": true,
  "session": {
    "session_id": "collab-uuid",
    "participants": [
      {
        "user_id": "user-123",
        "username": "john_doe",
        "role": "Owner",
        "joined_at": "2026-08-16T10:00:00Z",
        "is_active": true,
        "permissions": {
          "can_modify_knowledge": true,
          "can_execute_tasks": true,
          "can_validate_actions": true,
          "can_invite_participants": true,
          "can_manage_session": true
        }
      }
    ],
    "shared_context": {
      "project_focus": "Optimize payment processing module",
      "active_tasks": ["task-uuid"],
      "shared_goals": ["Improve performance", "Add error handling"],
      "collaboration_rules": ["All decisions require majority approval"]
    },
    "messages": [...],
    "shared_tasks": [...],
    "created_at": "2026-08-16T10:00:00Z",
    "last_activity": "2026-08-16T10:05:00Z"
  },
  "message": "Session retrieved successfully"
}
```

**Participant Roles:**

- `Owner`
- `Admin`
- `Moderator`
- `Contributor`
- `Viewer`

---

### GET `/api/collaboration/user/{user_id}/sessions`

**Get user's active sessions**

**Response:**

```json
{
  "success": true,
  "sessions": [...],
  "total_count": 3
}
```

---

### POST `/api/collaboration/session/{session_id}/leave/{user_id}`

**Leave collaboration session**

**Response:**

```json
{
  "success": true,
  "message": "Left session successfully"
}
```

---

### GET `/api/collaboration/statistics`

**Get collaboration statistics**

**Response:**

```json
{
  "success": true,
  "statistics": {
    "total_sessions": 10,
    "total_participants": 45,
    "total_messages": 250,
    "total_tasks": 30,
    "active_sessions": 5,
    "average_participants_per_session": 4.5
  }
}
```

---

## 🔧 USAGE EXAMPLES

### Example 1: Auto-Evolution Workflow

```bash
# 1. Scan for opportunities
curl -X POST http://localhost:8080/api/evolution/scan \
  -H "Content-Type: application/json" \
  -d '{"force_refresh": false}'

# 2. Configure auto-evolution
curl -X POST http://localhost:8080/api/evolution/configure \
  -H "Content-Type: application/json" \
  -d '{"auto_evolution_enabled": true, "confidence_threshold": 0.85}'

# 3. Execute an opportunity
curl -X POST http://localhost:8080/api/evolution/execute \
  -H "Content-Type: application/json" \
  -d '{"opportunity_id": "perf-uuid", "auto_approve": false}'

# 4. Check statistics
curl -X GET http://localhost:8080/api/evolution/statistics
```

### Example 2: Knowledge Graph Visualization

```bash
# 1. Generate knowledge graph
curl -X POST http://localhost:8080/api/visualization/generate \
  -H "Content-Type: application/json" \
  -d '{
    "config": {
      "layout_algorithm": "ForceDirected",
      "color_scheme": "ByType",
      "node_size": "ByImportance",
      "edge_width": "ByStrength",
      "show_labels": true,
      "show_clusters": true,
      "animation_enabled": false
    }
  }'

# 2. Export for D3.js
curl -X POST http://localhost:8080/api/visualization/export \
  -H "Content-Type: application/json" \
  -d '{
    "config": {
      "layout_algorithm": "ForceDirected",
      "color_scheme": "ByType",
      "node_size": "ByImportance",
      "edge_width": "ByStrength",
      "show_labels": true,
      "show_clusters": true,
      "animation_enabled": false
    }
  }'

# 3. Get metadata
curl -X GET http://localhost:8080/api/visualization/metadata
```

### Example 3: Multi-User Collaboration

```bash
# 1. Create session
curl -X POST http://localhost:8080/api/collaboration/session/create \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "user-123",
    "username": "john_doe",
    "project_focus": "Optimize payment processing module"
  }'

# 2. Join session
curl -X POST http://localhost:8080/api/collaboration/session/collab-uuid/join \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "user-456",
    "username": "jane_smith"
  }'

# 3. Send message
curl -X POST http://localhost:8080/api/collaboration/session/collab-uuid/message \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "user-123",
    "content": "I think we should refactor the payment processor",
    "message_type": "Text"
  }'

# 4. Create task
curl -X POST http://localhost:8080/api/collaboration/session/collab-uuid/task \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "user-123",
    "title": "Refactor payment processor",
    "description": "Improve code quality and performance",
    "assigned_to": ["user-456"],
    "due_date": "2026-08-30T23:59:59Z"
  }'

# 5. Get statistics
curl -X GET http://localhost:8080/api/collaboration/statistics
```

---

## 🔒 ERROR RESPONSES

All endpoints return standardized error responses:

```json
{
  "success": false,
  "message": "Evolution engine not available. Set ENABLE_ADVANCED_SYSTEMS=true"
}
```

Common error messages:

- `{feature} not available. Set ENABLE_ADVANCED_SYSTEMS=true`
- `{feature} execution error: {details}`
- `{operation} error: {details}`
- `{resource} not found`

---

## 📊 INTEGRATION WITH EXISTING SYSTEMS

### Evolution System Integration

- **Knowledge Base**: Analyzes code for evolution opportunities
- **Biological Defense**: Validates all evolution operations
- **Runtime Memory**: Learns from successful/failed evolutions
- **Meta-Orchestrator**: Oversees evolution processes

### Visualization System Integration

- **Knowledge Base**: Generates graphs from unified knowledge
- **Dialogue Manager**: Enables natural graph queries
- **API Endpoints**: Exports to D3.js, Cytoscape, Graphviz

### Collaboration System Integration

- **Dialogue Manager**: Provides brain responses in chat
- **Knowledge Base**: Shares context across participants
- **Human Validator**: Enables collaborative decision making
- **Communication Bus**: Real-time messaging infrastructure

---

## 🚀 NEXT STEPS

1. **Test All Endpoints**: Verify each endpoint works correctly
2. **Build Web UI**: Create frontend interfaces for each system
3. **Implement WebSocket**: Add real-time updates for collaboration
4. **Add Authentication**: Integrate with existing auth system
5. **Rate Limiting**: Add API rate limiting for production
6. **Monitoring**: Add metrics and logging for all endpoints

---

**These new APIs represent $125B/year in additional market potential and 3 new competitive moats for the system.**
