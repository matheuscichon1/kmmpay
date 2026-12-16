import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as IntentLauncher from 'expo-intent-launcher';
import { Alert, Platform } from 'react-native';
import { decrypt, encrypt } from './crypto';

/** Comprovantes: cada arquivo é cifrado (AES-256-GCM, chave do usuário) e fica só no aparelho.
 * Para abrir, é decifrado num arquivo temporário que é apagado ao reabrir o app. */
const DIR = `${FileSystem.documentDirectory}comprovantes/`;
const TMP = `${FileSystem.cacheDirectory}comprovante-aberto/`;
const MAX_BYTES = 6 * 1024 * 1024;

const newId = () => Array.from({ length: 24 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');

async function save(userId: string, uri: string, mime: string, name: string): Promise<string | null> {
  const info = await FileSystem.getInfoAsync(uri);
  if (info.exists && 'size' in info && (info.size ?? 0) > MAX_BYTES) {
    Alert.alert('Comprovante', 'Arquivo grande demais (máximo 6 MB).');
    return null;
  }
  const b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  const sealed = await encrypt(userId, JSON.stringify({ mime, name, b64 }));
  await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {});
  const id = newId();
  await FileSystem.writeAsStringAsync(`${DIR}${id}.enc`, sealed);
  return id;
}

export async function pickAttachment(userId: string, from: 'camera' | 'galeria' | 'arquivo'): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    if (from === 'arquivo') {
      const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
      if (r.canceled || !r.assets?.[0]) return null;
      const a = r.assets[0];
      return save(userId, a.uri, a.mimeType ?? 'application/pdf', a.name ?? 'comprovante');
    }
    const perm = from === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Comprovante', from === 'camera' ? 'Permita o uso da câmera para fotografar o comprovante.' : 'Permita o acesso às fotos para escolher o comprovante.');
      return null;
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5, exif: false };
    const r = from === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (r.canceled || !r.assets?.[0]) return null;
    return save(userId, r.assets[0].uri, r.assets[0].mimeType ?? 'image/jpeg', 'comprovante.jpg');
  } catch {
    Alert.alert('Comprovante', 'Não foi possível anexar o arquivo.');
    return null;
  }
}

export async function openAttachment(userId: string, id: string) {
  try {
    const sealed = await FileSystem.readAsStringAsync(`${DIR}${id}.enc`);
    const { mime, b64 } = JSON.parse(await decrypt(userId, sealed)) as { mime: string; name: string; b64: string };
    await FileSystem.makeDirectoryAsync(TMP, { intermediates: true }).catch(() => {});
    const ext = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg';
    const path = `${TMP}${id}.${ext}`;
    await FileSystem.writeAsStringAsync(path, b64, { encoding: FileSystem.EncodingType.Base64 });
    const uri = await FileSystem.getContentUriAsync(path);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: uri, type: mime, flags: 1 });
  } catch {
    Alert.alert('Comprovante', 'Não foi possível abrir este comprovante.');
  }
}

export async function deleteAttachments(ids: string[]) {
  if (Platform.OS === 'web') return;
  await Promise.all(ids.map((id) => FileSystem.deleteAsync(`${DIR}${id}.enc`, { idempotent: true })));
}

/** Apaga cópias decifradas deixadas por aberturas anteriores. */
export async function cleanOpenedAttachments() {
  if (Platform.OS === 'web') return;
  await FileSystem.deleteAsync(TMP, { idempotent: true }).catch(() => {});
}

/** Apaga todos os comprovantes (exclusão de dados / LGPD). */
export async function wipeAttachments() {
  if (Platform.OS === 'web') return;
  await FileSystem.deleteAsync(DIR, { idempotent: true }).catch(() => {});
  await cleanOpenedAttachments();
}
