/**
 * Stub de @react-native-async-storage/async-storage para el bundle web.
 *
 * @metamask/sdk (vía @wagmi/connectors) importa AsyncStorage en su entry
 * browser, pero solo lo usa en React Native. En web nunca se ejecuta;
 * el alias en next.config.mjs apunta acá para que webpack resuelva la
 * API completa (por si algún path la toca) sin arrastrar el paquete RN.
 */
const AsyncStorage = {
  getItem: async () => null,
  setItem: async () => undefined,
  removeItem: async () => undefined,
  mergeItem: async () => undefined,
  clear: async () => undefined,
  getAllKeys: async () => [],
  multiGet: async () => [],
  multiSet: async () => undefined,
  multiRemove: async () => undefined,
};

export default AsyncStorage;
