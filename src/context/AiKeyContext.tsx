import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  clearGeminiApiKey,
  GEMINI_MODEL,
  getStoredGeminiApiKey,
  maskGeminiApiKey,
  saveGeminiApiKey,
  subscribeToGeminiApiKeyChange,
  type ApiKeyValidationResult,
} from '../services/aiService';

export interface OpenApiKeyModalOptions {
  reason?: string;
  onKeySaved?: () => void;
}

export interface AiKeyContextValue {
  apiKey: string | null;
  hasApiKey: boolean;
  maskedApiKey: string;
  modelName: string;
  isApiKeyModalOpen: boolean;
  modalReason: string | null;
  saveKey: (rawKey: string) => ApiKeyValidationResult;
  clearKey: () => void;
  openApiKeyModal: (options?: OpenApiKeyModalOptions) => void;
  closeApiKeyModal: () => void;
  notifyModalKeySaved: () => void;
}

const AiKeyContext = createContext<AiKeyContextValue | undefined>(undefined);

export function AiKeyProvider({ children }: { children: React.ReactNode }) {
  const [apiKey, setApiKey] = useState<string | null>(() =>
    getStoredGeminiApiKey()
  );
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [modalReason, setModalReason] = useState<string | null>(null);
  const onKeySavedCallbackRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setApiKey(getStoredGeminiApiKey());
    return subscribeToGeminiApiKeyChange(() => {
      setApiKey(getStoredGeminiApiKey());
    });
  }, []);

  const saveKey = useCallback((rawKey: string): ApiKeyValidationResult => {
    const result = saveGeminiApiKey(rawKey);
    if (result.valid) {
      setApiKey(result.key);
    }
    return result;
  }, []);

  const clearKey = useCallback(() => {
    clearGeminiApiKey();
    setApiKey(null);
  }, []);

  const openApiKeyModal = useCallback((options?: OpenApiKeyModalOptions) => {
    setModalReason(options?.reason ?? null);
    onKeySavedCallbackRef.current = options?.onKeySaved ?? null;
    setIsApiKeyModalOpen(true);
  }, []);

  const closeApiKeyModal = useCallback(() => {
    setIsApiKeyModalOpen(false);
    setModalReason(null);
    onKeySavedCallbackRef.current = null;
  }, []);

  const notifyModalKeySaved = useCallback(() => {
    const cb = onKeySavedCallbackRef.current;
    onKeySavedCallbackRef.current = null;
    setIsApiKeyModalOpen(false);
    setModalReason(null);
    if (cb) {
      cb();
    }
  }, []);

  const value = useMemo<AiKeyContextValue>(
    () => ({
      apiKey,
      hasApiKey: apiKey !== null,
      maskedApiKey: maskGeminiApiKey(apiKey),
      modelName: GEMINI_MODEL,
      isApiKeyModalOpen,
      modalReason,
      saveKey,
      clearKey,
      openApiKeyModal,
      closeApiKeyModal,
      notifyModalKeySaved,
    }),
    [
      apiKey,
      isApiKeyModalOpen,
      modalReason,
      saveKey,
      clearKey,
      openApiKeyModal,
      closeApiKeyModal,
      notifyModalKeySaved,
    ]
  );

  return (
    <AiKeyContext.Provider value={value}>{children}</AiKeyContext.Provider>
  );
}

export function useAiKey(): AiKeyContextValue {
  const ctx = useContext(AiKeyContext);
  if (!ctx) {
    throw new Error('useAiKey musi być używany wewnątrz AiKeyProvider');
  }
  return ctx;
}
