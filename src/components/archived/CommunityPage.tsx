/**
 * CommunityPage - Community groups and chat component
 * 
 * Features:
 * - View available community groups
 * - Join public groups
 * - Group chat functionality
 * - Member management
 */

import React, { useState, useEffect } from 'react';
import { RequireAuth } from './RequireAuth';

interface CommunityGroup {
  id: string;
  name: string;
  slug: string;
  description: string;
  type: 'public' | 'private';
  member_count: number;
  isMember?: boolean;
  userRole?: string;
}

interface CommunityMessage {
  id: string;
  content: string;
  message_type: 'text' | 'image' | 'file' | 'system';
  created_at: string;
  author: {
    id: string;
    display_name: string;
    avatar_url?: string;
  };
}

interface Member {
  id: string;
  display_name: string;
  avatar_url?: string;
  role: string;
  joinedAt: string;
}

export const CommunityPage: React.FC = () => {
  const [groups, setGroups] = useState<{
    memberGroups: CommunityGroup[];
    availableGroups: CommunityGroup[];
  }>({ memberGroups: [], availableGroups: [] });
  const [selectedGroup, setSelectedGroup] = useState<CommunityGroup | null>(null);
  const [messages, setMessages] = useState<CommunityMessage[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetchGroups();
  }, []);

  useEffect(() => {
    if (selectedGroup) {
      fetchMessages();
      fetchMembers();
    }
  }, [selectedGroup]);

  const fetchGroups = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/v1/community/groups', {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });
      const data = await response.json();
      setGroups(data);
    } catch (error) {
      console.error('Failed to fetch groups:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchMessages = async () => {
    if (!selectedGroup) return;

    try {
      const response = await fetch(`/api/v1/community/groups/${selectedGroup.id}/messages`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });
      const data = await response.json();
      setMessages(data.messages || []);
    } catch (error) {
      console.error('Failed to fetch messages:', error);
    }
  };

  const fetchMembers = async () => {
    if (!selectedGroup) return;

    try {
      const response = await fetch(`/api/v1/community/groups/${selectedGroup.id}/members`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });
      const data = await response.json();
      setMembers(data.members || []);
    } catch (error) {
      console.error('Failed to fetch members:', error);
    }
  };

  const joinGroup = async (groupId: string) => {
    try {
      const response = await fetch(`/api/v1/community/groups/${groupId}/join`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });

      if (response.ok) {
        await fetchGroups();
      }
    } catch (error) {
      console.error('Failed to join group:', error);
    }
  };

  const leaveGroup = async (groupId: string) => {
    try {
      const response = await fetch(`/api/v1/community/groups/${groupId}/leave`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });

      if (response.ok) {
        setSelectedGroup(null);
        await fetchGroups();
      }
    } catch (error) {
      console.error('Failed to leave group:', error);
    }
  };

  const sendMessage = async () => {
    if (!selectedGroup || !newMessage.trim()) return;

    try {
      setSending(true);
      const response = await fetch(`/api/v1/community/groups/${selectedGroup.id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({ content: newMessage }),
      });

      if (response.ok) {
        setNewMessage('');
        await fetchMessages();
      }
    } catch (error) {
      console.error('Failed to send message:', error);
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Cargando comunidad...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50">
      {/* Header */}
      <div className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <h1 className="text-4xl font-bold text-gray-900">Comunidad</h1>
          <p className="mt-2 text-gray-600">
            Conecta con otras familias y comparte experiencias
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {!selectedGroup ? (
          /* Groups List View */
          <div className="space-y-8">
            {/* My Groups */}
            {groups.memberGroups.length > 0 && (
              <div>
                <h2 className="text-2xl font-bold text-gray-900 mb-4">Mis Grupos</h2>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {groups.memberGroups.map((group) => (
                    <div
                      key={group.id}
                      className="bg-white rounded-lg shadow p-6 hover:shadow-lg transition-shadow cursor-pointer"
                      onClick={() => setSelectedGroup(group)}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="text-lg font-semibold text-gray-900">{group.name}</h3>
                          <p className="mt-2 text-gray-600 text-sm line-clamp-2">{group.description}</p>
                        </div>
                        <span className="px-2 py-1 bg-green-100 text-green-700 rounded text-xs">
                          {group.type}
                        </span>
                      </div>
                      <div className="mt-4 flex items-center justify-between text-sm text-gray-500">
                        <span>{group.member_count} miembros</span>
                        <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded">
                          {group.userRole}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Available Groups */}
            {groups.availableGroups.length > 0 && (
              <div>
                <h2 className="text-2xl font-bold text-gray-900 mb-4">Grupos Disponibles</h2>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {groups.availableGroups.map((group) => (
                    <div
                      key={group.id}
                      className="bg-white rounded-lg shadow p-6 hover:shadow-lg transition-shadow"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="text-lg font-semibold text-gray-900">{group.name}</h3>
                          <p className="mt-2 text-gray-600 text-sm line-clamp-2">{group.description}</p>
                        </div>
                        <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs">
                          {group.type}
                        </span>
                      </div>
                      <div className="mt-4 flex items-center justify-between">
                        <span className="text-sm text-gray-500">{group.member_count} miembros</span>
                        <button
                          onClick={() => joinGroup(group.id)}
                          className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm"
                        >
                          Unirse
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {groups.memberGroups.length === 0 && groups.availableGroups.length === 0 && (
              <div className="bg-white rounded-lg shadow p-8 text-center">
                <p className="text-gray-500">No hay grupos disponibles</p>
              </div>
            )}
          </div>
        ) : (
          /* Group Chat View */
          <div className="bg-white rounded-lg shadow overflow-hidden">
            {/* Chat Header */}
            <div className="bg-gradient-to-r from-green-600 to-blue-600 text-white p-4">
              <div className="flex items-center justify-between">
                <div>
                  <button
                    onClick={() => setSelectedGroup(null)}
                    className="flex items-center gap-2 hover:opacity-80"
                  >
                    <span>←</span>
                    <span className="font-semibold">{selectedGroup.name}</span>
                  </button>
                  <p className="text-sm opacity-90 mt-1">{selectedGroup.description}</p>
                </div>
                <button
                  onClick={() => leaveGroup(selectedGroup.id)}
                  className="px-3 py-1 bg-white/20 rounded hover:bg-white/30 text-sm"
                >
                  Salir del grupo
                </button>
              </div>
            </div>

            <div className="flex h-[600px]">
              {/* Messages Area */}
              <div className="flex-1 flex flex-col">
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${message.author.id === localStorage.getItem('userId') ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                          message.author.id === localStorage.getItem('userId')
                            ? 'bg-green-600 text-white'
                            : 'bg-gray-100 text-gray-900'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-sm">{message.author.display_name}</span>
                          <span className="text-xs opacity-70">
                            {new Date(message.created_at).toLocaleTimeString('es-ES', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="text-sm">{message.content}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Message Input */}
                <div className="border-t p-4">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                      placeholder="Escribe un mensaje..."
                      className="flex-1 px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                    />
                    <button
                      onClick={sendMessage}
                      disabled={sending || !newMessage.trim()}
                      className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
                    >
                      {sending ? 'Enviando...' : 'Enviar'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Members Sidebar */}
              <div className="w-64 border-l p-4 overflow-y-auto">
                <h3 className="font-semibold text-gray-900 mb-4">Miembros ({members.length})</h3>
                <div className="space-y-3">
                  {members.map((member) => (
                    <div key={member.id} className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-gradient-to-br from-purple-500 to-blue-500 rounded-full flex items-center justify-center text-white font-semibold">
                        {member.display_name.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-900">{member.display_name}</p>
                        <p className="text-xs text-gray-500">{member.role}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CommunityPage;