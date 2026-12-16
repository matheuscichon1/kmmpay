import React, { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, KeyboardAvoidingView } from 'react-native';
import { useStore } from '../store';
import { colors } from '../theme';
import { MAX_CATEGORY_NAME, TxType } from '../types';
import { Button, Card, Segmented } from './ui';

/** Cadastro de categorias: criar, renomear, excluir (ou arquivar, se já usada) e reativar. */
export default function CategoryManager({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { categories, transactions, addCategory, renameCategory, removeCategory, restoreCategory } = useStore();
  const [type, setType] = useState<TxType>('despesa');
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [error, setError] = useState('');

  const list = categories.filter((c) => c.type === type).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const active = list.filter((c) => !c.archived);
  const archived = list.filter((c) => c.archived);
  const usage = (name: string) => transactions.filter((t) => t.type === type && t.category === name).length;

  const create = async () => {
    const r = await addCategory(type, newName);
    if (!r.ok) return setError(r.error);
    setNewName('');
    setError('');
  };

  const saveRename = async () => {
    if (!editingId) return;
    const r = await renameCategory(editingId, editName);
    if (!r.ok) return setError(r.error);
    setEditingId(null);
    setError('');
  };

  const unused = active.filter((c) => !usage(c.name));
  const removeUnused = () => {
    // mantém ao menos uma categoria ativa para poder lançar
    const keep = unused.length === active.length ? 1 : 0;
    const targets = unused.slice(0, unused.length - keep);
    if (!targets.length) return Alert.alert('Nada para remover', 'Todas as categorias têm lançamentos.');
    Alert.alert(
      'Remover categorias sem uso',
      `Excluir ${targets.length} categoria(s) de ${type === 'receita' ? 'receita' : 'despesa'} sem nenhum lançamento?\n\n${targets.map((c) => c.name).join(', ')}`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: `Excluir ${targets.length}`, style: 'destructive', onPress: async () => { for (const c of targets) await removeCategory(c.id); } },
      ],
    );
  };

  const confirmRemove = (id: string, name: string) => {
    const n = usage(name);
    Alert.alert(
      n ? 'Arquivar categoria' : 'Excluir categoria',
      n
        ? `"${name}" tem ${n} ${n === 1 ? 'lançamento' : 'lançamentos'}. Ela será arquivada: some do cadastro de novos lançamentos, mas o histórico e os relatórios continuam.`
        : `Excluir a categoria "${name}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: n ? 'Arquivar categoria' : 'Excluir categoria', style: 'destructive', onPress: () => removeCategory(id) },
      ],
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
<ScrollView contentContainerStyle={{ padding: 16, paddingTop: 48, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={onClose} hitSlop={10}><Text style={{ color: colors.primary, fontSize: 16 }}>Fechar</Text></Pressable>
        <Text style={s.h1}>Categorias</Text>
        <Segmented
          value={type}
          onChange={(t) => { setType(t); setEditingId(null); setError(''); }}
          options={[
            { value: 'receita', label: 'Receitas', color: colors.receita },
            { value: 'despesa', label: 'Despesas', color: colors.despesa },
          ]}
        />

        <Card style={{ marginTop: 12 }}>
          <Text style={s.label}>Nova categoria de {type === 'receita' ? 'receita' : 'despesa'}</Text>
          <TextInput placeholderTextColor={colors.muted} style={s.input} value={newName} onChangeText={(t) => { setNewName(t); setError(''); }} maxLength={MAX_CATEGORY_NAME}
            placeholder={type === 'receita' ? 'Ex.: Encomendas' : 'Ex.: Embalagens'} onSubmitEditing={create} returnKeyType="done" />
          <View style={{ height: 10 }} />
          <Button title="Adicionar categoria" color={type === 'receita' ? colors.receita : colors.despesa} onPress={create} />
          {!!error && <Text style={s.err}>{error}</Text>}
        </Card>

        <Card>
          <Text style={s.label}>Em uso ({active.length})</Text>
          {unused.length > 0 && (
            <Pressable onPress={removeUnused} hitSlop={14} style={{ marginBottom: 6 }}>
              <Text style={[s.action, { color: colors.despesa, marginLeft: 0 }]}>Remover categorias sem uso ({unused.length})</Text>
            </Pressable>
          )}
          {active.map((c) => (
            <View key={c.id} style={s.row}>
              {editingId === c.id ? (
                <>
                  <TextInput placeholderTextColor={colors.muted} style={[s.input, { flex: 1 }]} value={editName} onChangeText={(t) => { setEditName(t); setError(''); }} maxLength={MAX_CATEGORY_NAME} autoFocus onSubmitEditing={saveRename} />
                  <Pressable onPress={saveRename} hitSlop={14}><Text style={s.action}>Salvar</Text></Pressable>
                  <Pressable onPress={() => setEditingId(null)} hitSlop={14}><Text style={[s.action, { color: colors.muted }]}>Cancelar</Text></Pressable>
                </>
              ) : (
                <>
                  <View style={{ flex: 1 }}>
                    <Text style={s.name}>{c.name}</Text>
                    <Text style={s.meta}>{usage(c.name)} {usage(c.name) === 1 ? 'lançamento' : 'lançamentos'}</Text>
                  </View>
                  <Pressable onPress={() => { setEditingId(c.id); setEditName(c.name); setError(''); }} hitSlop={14}><Text style={s.action}>Renomear</Text></Pressable>
                  <Pressable onPress={() => confirmRemove(c.id, c.name)} hitSlop={14}><Text style={[s.action, { color: colors.despesa }]}>{usage(c.name) ? 'Arquivar' : 'Excluir'}</Text></Pressable>
                </>
              )}
            </View>
          ))}
        </Card>

        {archived.length > 0 && (
          <Card>
            <Text style={s.label}>Arquivadas ({archived.length})</Text>
            {archived.map((c) => (
              <View key={c.id} style={s.row}>
                <View style={{ flex: 1 }}>
                  <Text style={[s.name, { color: colors.muted }]}>{c.name}</Text>
                  <Text style={s.meta}>{usage(c.name)} {usage(c.name) === 1 ? 'lançamento' : 'lançamentos'}</Text>
                </View>
                <Pressable onPress={() => restoreCategory(c.id)} hitSlop={14}><Text style={s.action}>Reativar</Text></Pressable>
              </View>
            ))}
          </Card>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  h1: { fontSize: 24, fontWeight: '800', color: colors.text, marginVertical: 12 },
  label: { fontSize: 13, fontWeight: '700', color: colors.muted, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, fontSize: 15, backgroundColor: colors.card, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  name: { fontSize: 15, color: colors.text, fontWeight: '600' },
  meta: { fontSize: 12, color: colors.muted },
  action: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  err: { color: colors.despesa, marginTop: 8, fontSize: 12 },
});
