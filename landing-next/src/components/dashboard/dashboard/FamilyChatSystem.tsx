/**
 * FamilyChatSystem for Real-time Family Messaging
 *
 * Real-time messaging system:
 * - One-to-one and group conversations
 * - Message types: text, image, voice, location, reactions
 * - Read receipts and typing indicators
 * - Message threading and replies
 * - Attachment support
 */

import { useState, useEffect, useRef } from 'react';
import { authenticatedFetch } from '@/lib/api';
import {
  MessageSquare,
  Send,
  Smile,
  Paperclip,
  Mic,
  MoreVertical,
  Users,
  Phone,
  Video,
  Search,
  Bell,
} from 'lucide-react';
import { VirtualList } from '../../ui/VirtualList';

interface FamilyMessage {
  id: string;
  conversation_id: string;
  sender_user_id?: string;
  sender_child_id?: string;
  content: string;
  message_type: 'text' | 'image' | 'voice' | 'file' | 'location' | 'system' | 'reaction';
  attachments: any[];
  is_edited: boolean;
  read_by: Record<string, string>;
  reply_to_message_id?: string;
  created_at: string;
}

interface FamilyConversation {
  id: string;
  conversation_name?: string;
  conversation_type: 'one_to_one' | 'group' | 'family' | 'parent_child';
  participant_user_ids: string[];
  participant_child_ids: string[];
  last_message_at: string;
  last_message_preview: string;
  is_pinned: boolean;
  unread_count: number;
}

export default function FamilyChatSystem({
  familyId,
  userId,
}: {
  familyId?: string;
  userId?: string;
}) {
  const [conversations, setConversations] = useState<FamilyConversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<FamilyConversation | null>(null);
  const [messages, setMessages] = useState<FamilyMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchConversations();
  }, [familyId, userId]);

  useEffect(() => {
    if (activeConversation) {
      fetchMessages(activeConversation.id);
      // Marcar leída — el unread_count del sidebar se recalcula en el próximo fetch
      authenticatedFetch(`/api/v1/family-chat/conversations/${activeConversation.id}/read`, {
        method: 'POST',
      })
        .then(() => fetchConversations())
        .catch(() => {});
    }
  }, [activeConversation]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const [isCreating, setIsCreating] = useState(false);

  const fetchConversations = async () => {
    try {
      const res = await authenticatedFetch('/api/v1/family-chat/conversations');
      if (!res.ok) {
        setConversations([]);
        return;
      }
      const data = await res.json();
      setConversations(data.conversations ?? []);
    } catch {
      setConversations([]);
    }
  };

  const fetchMessages = async (conversationId: string) => {
    try {
      const res = await authenticatedFetch(
        `/api/v1/family-chat/conversations/${conversationId}/messages`
      );
      if (!res.ok) {
        setMessages([]);
        return;
      }
      const data = await res.json();
      setMessages(data.messages ?? []);
    } catch {
      setMessages([]);
    }
  };

  const createConversation = async () => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const res = await authenticatedFetch('/api/v1/family-chat/conversations', {
        method: 'POST',
        body: JSON.stringify({ conversation_name: 'Chat familiar', conversation_type: 'family' }),
      });
      if (res.ok) {
        const data = await res.json();
        await fetchConversations();
        if (data.conversation) setActiveConversation(data.conversation);
      }
    } finally {
      setIsCreating(false);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = async () => {
    if (!newMessage.trim() || !activeConversation) return;

    const content = newMessage.trim();
    setNewMessage('');
    setIsTyping(false);

    try {
      const res = await authenticatedFetch(
        `/api/v1/family-chat/conversations/${activeConversation.id}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ content, message_type: 'text' }),
        }
      );
      if (res.ok) {
        await fetchMessages(activeConversation.id);
        fetchConversations();
      } else {
        setNewMessage(content);
      }
    } catch {
      setNewMessage(content);
    }
  };

  return (
    <div
      className="bg-[#151B2E] rounded-2xl border border-white/[0.08] overflow-hidden flex"
      style={{ height: '600px' }}
    >
      {/* Conversations Sidebar */}
      <div className="w-80 border-r border-white/[0.08] flex flex-col">
        <div className="p-4 border-b border-white/[0.08]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <MessageSquare className="w-5 h-5" />
              Mensajes
            </h3>
            <button disabled title="Próximamente" className="p-2 hover:bg-white/[0.06] rounded-lg">
              <MoreVertical className="w-5 h-5 text-slate-400" />
            </button>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-600" />
            <input
              type="text"
              placeholder="Buscar conversaciones..."
              className="w-full pl-10 pr-4 py-2 bg-white/[0.06] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {conversations.length === 0 ? (
            <div className="p-6 text-center text-slate-500">
              <MessageSquare className="w-10 h-10 mx-auto mb-2 text-slate-600" />
              <p className="text-sm font-medium">No hay conversaciones todavía</p>
              <p className="text-xs mt-1 text-slate-600 mb-3">
                Creá el chat familiar para dejar mensajes persistentes.
              </p>
              <button
                onClick={createConversation}
                disabled={isCreating}
                className="px-3 py-1.5 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
              >
                {isCreating ? 'Creando…' : 'Crear chat familiar'}
              </button>
            </div>
          ) : (
            <VirtualList
              items={conversations}
              height={400}
              renderItem={(conversation, index) => (
                <ConversationItem
                  key={conversation.id}
                  conversation={conversation}
                  isActive={activeConversation?.id === conversation.id}
                  onClick={() => setActiveConversation(conversation)}
                />
              )}
            />
          )}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col">
        {activeConversation ? (
          <>
            {/* Chat Header */}
            <div className="p-4 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-indigo-500/150/15 rounded-full flex items-center justify-center">
                  <Users className="w-5 h-5 text-indigo-300" />
                </div>
                <div>
                  <h4 className="font-semibold text-white">
                    {activeConversation.conversation_name}
                  </h4>
                  <p className="text-xs text-slate-500">
                    {activeConversation.participant_user_ids.length +
                      activeConversation.participant_child_ids.length}{' '}
                    participantes
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  disabled
                  title="Próximamente"
                  className="p-2 hover:bg-white/[0.06] rounded-lg"
                >
                  <Phone className="w-5 h-5 text-slate-400" />
                </button>
                <button
                  disabled
                  title="Próximamente"
                  className="p-2 hover:bg-white/[0.06] rounded-lg"
                >
                  <Video className="w-5 h-5 text-slate-400" />
                </button>
                <button
                  disabled
                  title="Próximamente"
                  className="p-2 hover:bg-white/[0.06] rounded-lg"
                >
                  <MoreVertical className="w-5 h-5 text-slate-400" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.map((msg) => (
                <MessageBubble key={msg.id} message={msg} isOwn={msg.sender_user_id === userId} />
              ))}
              <div ref={messagesEndRef} />
            </div>

            {/* Message Input */}
            <div className="p-4 border-t border-white/[0.08]">
              <div className="flex items-center gap-2">
                <button
                  disabled
                  title="Próximamente"
                  className="p-2 hover:bg-white/[0.06] rounded-lg"
                >
                  <Paperclip className="w-5 h-5 text-slate-400" />
                </button>
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => {
                    setNewMessage(e.target.value);
                    setIsTyping(e.target.value.length > 0);
                  }}
                  onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                  placeholder="Escribe un mensaje..."
                  className="flex-1 px-4 py-2 bg-white/[0.06] rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  disabled
                  title="Próximamente"
                  className="p-2 hover:bg-white/[0.06] rounded-lg"
                >
                  <Smile className="w-5 h-5 text-slate-400" />
                </button>
                <button
                  onClick={handleSendMessage}
                  className="p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
                >
                  <Send className="w-5 h-5" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-slate-500">
            <div className="text-center">
              <MessageSquare className="w-16 h-16 mx-auto mb-4 text-slate-600" />
              <p className="text-lg font-medium">Selecciona una conversación</p>
              <p className="text-sm mt-2 text-slate-600">O comenzá una nueva</p>
              <button
                onClick={createConversation}
                disabled={isCreating}
                className="mt-3 px-3 py-1.5 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
              >
                {isCreating ? 'Creando…' : 'Nuevo chat'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ConversationItem({ conversation, isActive, onClick }: any) {
  return (
    <button
      onClick={onClick}
      className={`w-full p-4 text-left transition-colors ${
        isActive
          ? 'bg-indigo-500/15 border-l-4 border-indigo-400'
          : 'hover:bg-white/[0.04] border-l-4 border-transparent'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 bg-indigo-500/150/15 rounded-full flex items-center justify-center flex-shrink-0">
          <Users className="w-6 h-6 text-indigo-300" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-1">
            <h4 className="font-semibold text-white truncate">{conversation.conversation_name}</h4>
            <span className="text-xs text-slate-500">
              {new Date(conversation.last_message_at).toLocaleTimeString('es-ES', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
          <p className="text-sm text-slate-400 truncate">{conversation.last_message_preview}</p>
        </div>
        {conversation.unread_count > 0 && (
          <div className="bg-indigo-600 text-white text-xs font-bold px-2 py-1 rounded-full">
            {conversation.unread_count}
          </div>
        )}
      </div>
    </button>
  );
}

function MessageBubble({ message, isOwn }: { message: FamilyMessage; isOwn: boolean }) {
  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-xs lg:max-w-md px-4 py-2 rounded-2xl ${
          isOwn ? 'bg-indigo-600 text-white' : 'bg-white/[0.06] text-white'
        }`}
      >
        <p className="text-sm">{message.content}</p>
        <div
          className={`flex items-center justify-end gap-1 mt-1 text-xs ${
            isOwn ? 'text-indigo-200' : 'text-slate-500'
          }`}
        >
          <span>
            {new Date(message.created_at).toLocaleTimeString('es-ES', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
          {message.read_by && Object.keys(message.read_by).length > 0 && <span>✓✓</span>}
        </div>
      </div>
    </div>
  );
}
