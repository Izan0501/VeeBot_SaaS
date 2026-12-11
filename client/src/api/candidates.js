import { API_URL, getHeaders } from './config';

/** Igual que en features.js: preserva `status` y `detail` para que la UI distinga cuota de error real. */
async function parseOrThrow(res, fallbackMessage) {
    const text = await res.text();
    let data = {};
    try {
        if (text) data = JSON.parse(text);
    } catch {
        if (!res.ok) {
            const err = new Error(fallbackMessage);
            err.status = res.status;
            throw err;
        }
        throw new Error('Respuesta inválida del servidor');
    }

    if (!res.ok) {
        const err = new Error(data.detail || fallbackMessage);
        err.status = res.status;
        err.detail = data.detail;
        throw err;
    }
    return data;
}

export const candidatesAPI = {
    getAll: async () => {
        const res = await fetch(`${API_URL}/candidates`, {
            method: 'GET',
            headers: getHeaders()
        });

        const text = await res.text();
        const data = text ? JSON.parse(text) : [];

        if (!res.ok) throw new Error('Error al obtener candidatos');
        return data;
    },

    getById: async (candidateId) => {
        const res = await fetch(`${API_URL}/candidates/${candidateId}`, {
            method: 'GET',
            headers: getHeaders()
        });
        return parseOrThrow(res, 'Error al obtener candidato');
    },

    // El backend recupera el CV (RAG), consume cuota y persiste los dos turnos
    chatWithCandidate: async (candidateId, message) => {
        const formData = new FormData();
        formData.append('query', message);

        const res = await fetch(`${API_URL}/chat/${candidateId}`, {
            method: 'POST',
            headers: getHeaders(true),
            body: formData,
        });

        // { response, candidate, user_turn_count }
        return parseOrThrow(res, 'Error al conectar con el Gemelo Digital');
    },

    delete: async (id) => {
        const res = await fetch(`${API_URL}/candidates/${id}`, {
            method: 'DELETE',
            headers: getHeaders()
        });
        if (!res.ok) throw new Error('Error al eliminar candidato');
        return true;
    },

    deleteAll: async () => {
        const res = await fetch(`${API_URL}/candidates`, {
            method: 'DELETE',
            headers: getHeaders()
        });
        return parseOrThrow(res, 'Error al vaciar tabla');
    },

    // Acepta FormData directamente (ya construido en ImportData).
    // El análisis lo encola el backend: la respuesta ya no trae el texto del CV.
    upload: async (formData) => {
        const res = await fetch(`${API_URL}/upload`, {
            method: 'POST',
            headers: getHeaders(true), // omite Content-Type para que el browser setee el boundary
            body: formData,
        });

        // { status, message, candidates: [{id, name, status, duplicate}], errors }
        return parseOrThrow(res, 'Error al subir archivos');
    },

    // Borra la memoria del Digital Twin; el contador de cuota no se reinicia
    deleteTwinMemory: async (candidateId) => {
        const res = await fetch(`${API_URL}/twins/${candidateId}/memory`, {
            method: 'DELETE',
            headers: getHeaders()
        });
        return parseOrThrow(res, 'Error al borrar la memoria del Digital Twin');
    },

    // Carga la memoria del Digital Twin; `user_turn_count` sale de usage_counters
    getTwinMemory: async (candidateId) => {
        const res = await fetch(`${API_URL}/twins/${candidateId}/memory`, {
            method: 'GET',
            headers: getHeaders()
        });
        if (!res.ok) return { history: [], user_turn_count: 0 };
        return await res.json(); // { history: [{id, role, content}], user_turn_count }
    },
};
