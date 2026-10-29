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
    }
  }, [activeConversation]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const fetchConversations = async () => {
    // Mock data for development
    setConversations([
      {
        id: 'conv-1',
        conversation_name: 'Familia',
        conversation_type: 'family',
        participant_user_ids: [userId || 'user-1'],
        participant_child_ids: ['child-1', 'child-2'],
        last_message_at: new Date().toISOString(),
        last_message_preview: '¿Cuándo cenan?',
        is_pinned: true,
        unread_count: 2,
      },
      {
        id: 'conv-2',
        conversation_name: 'Mateo',
        conversation_type: 'parent_child',
        participant_user_ids: [userId || 'user-1'],
        participant_child_ids: ['child-1'],
        last_message_at: new Date(Date.now() - 3600000).toISOString(),
        last_message_preview: 'Papá, ¿puedo jugar más 30 min?',
        is_pinned: false,
        unread_count: 1,
      },
    ]);
  };

  const fetchMessages = async (conversationId: string) => {
    // Mock data
    setMessages([
      {
        id: 'msg-1',
        conversation_id: conversationId,
        sender_user_id: userId,
        content: '¿Cómo estuvo el día en la escuela?',
        message_type: 'text',
        attachments: [],
        is_edited: false,
        read_by: {},
        created_at: new Date(Date.now() - 7200000).toISOString(),
      },
      {
        id: 'msg-2',
        conversation_id: conversationId,
        sender_child_id: 'child-1',
        content: '¡Bien! Terminé la tarea de matemáticas',
        message_type: 'text',
        attachments: [],
        is_edited: false,
        read_by: {},
        created_at: new Date(Date.now() - 3600000).toISOString(),
      },
      {
        id: 'msg-3',
        conversation_id: conversationId,
        sender_child_id: 'child-1',
        content: '¿Puedo jugar más 30 min?',
        message_type: 'text',
        attachments: [],
        is_edited: false,
        read_by: {},
        created_at: new Date(Date.now() - 1800000).toISOString(),
      },
    ]);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = () => {
    if (!newMessage.trim() || !activeConversation) return;

    const message: FamilyMessage = {
      id: `msg-${Date.now()}`,
      conversation_id: activeConversation.id,
      sender_user_id: userId,
      content: newMessage,
      message_type: 'text',
      attachments: [],
      is_edited: false,
      read_by: {},
      created_at: new Date().toISOString(),
    };

    setMessages([...messages, message]);
    setNewMessage('');
    setIsTyping(false);
  };

  return (
    <div
      className="bg-white rounded-2xl border border-gray-200 overflow-hidden flex"
      style={{ height: '600px' }}
    >
      {/* Conversations Sidebar */}
      <div className="w-80 border-r border-gray-200 flex flex-col">
        <div className="p-4 border-b border-gray-200">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <MessageSquare className="w-5 h-5" />
              Mensajes
            </h3>
            <button className="p-2 hover:bg-gray-100 rounded-lg">
              <MoreVertical className="w-5 h-5 text-gray-600" />
            </button>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar conversaciones..."
              className="w-full pl-10 pr-4 py-2 bg-gray-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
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
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col">
        {activeConversation ? (
          <>
            {/* Chat Header */}
            <div className="p-4 border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-indigo-100 rounded-full flex items-center justify-center">
                  <Users className="w-5 h-5 text-indigo-600" />
                </div>
                <div>
                  <h4 className="font-semibold text-gray-900">
                    {activeConversation.conversation_name}
                  </h4>
                  <p className="text-xs text-gray-500">
                    {activeConversation.participant_user_ids.length +
                      activeConversation.participant_child_ids.length}{' '}
                    participantes
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button className="p-2 hover:bg-gray-100 rounded-lg">
                  <Phone className="w-5 h-5 text-gray-600" />
                </button>
                <button className="p-2 hover:bg-gray-100 rounded-lg">
                  <Video className="w-5 h-5 text-gray-600" />
                </button>
                <button className="p-2 hover:bg-gray-100 rounded-lg">
                  <MoreVertical className="w-5 h-5 text-gray-600" />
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
            <div className="p-4 border-t border-gray-200">
              <div className="flex items-center gap-2">
                <button className="p-2 hover:bg-gray-100 rounded-lg">
                  <Paperclip className="w-5 h-5 text-gray-600" />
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
                  className="flex-1 px-4 py-2 bg-gray-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button className="p-2 hover:bg-gray-100 rounded-lg">
                  <Smile className="w-5 h-5 text-gray-600" />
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
          <div className="flex-1 flex items-center justify-center text-gray-500">
            <div className="text-center">
              <MessageSquare className="w-16 h-16 mx-auto mb-4 text-gray-300" />
              <p className="text-lg font-medium">Selecciona una conversación</p>
              <p className="text-sm mt-2">O comienza una nueva</p>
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
          ? 'bg-indigo-50 border-l-4 border-indigo-600'
          : 'hover:bg-gray-50 border-l-4 border-transparent'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center flex-shrink-0">
          <Users className="w-6 h-6 text-indigo-600" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-1">
            <h4 className="font-semibold text-gray-900 truncate">
              {conversation.conversation_name}
            </h4>
            <span className="text-xs text-gray-500">
              {new Date(conversation.last_message_at).toLocaleTimeString('es-ES', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
          <p className="text-sm text-gray-600 truncate">{conversation.last_message_preview}</p>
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
          isOwn ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-900'
        }`}
      >
        <p className="text-sm">{message.content}</p>
        <div
          className={`flex items-center justify-end gap-1 mt-1 text-xs ${
            isOwn ? 'text-indigo-200' : 'text-gray-500'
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
