import { API_URL, getHeaders } from './config';

/**
 * Lee la respuesta y, si falla, lanza un Error con `status` y el `detail` del backend.
 * El status y el detail importan: la UI distingue el 403 de cuota ("Premium Feature")
 * de un error de red para mostrar el aviso correcto.
 */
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

export const featuresAPI = {
    // La IA corre en el backend: este endpoint consume cuota y persiste los dos turnos
    analyzeChat: async (query) => {
        const formData = new FormData();
        formData.append('query', query);

        const res = await fetch(`${API_URL}/analyze`, {
            method: 'POST',
            headers: getHeaders(true), // multipart: el browser pone el boundary
            body: formData
        });

        return parseOrThrow(res, 'Error en IA'); // { response, usage_count }
    },

    getDashboardHistory: async () => {
        const res = await fetch(`${API_URL}/chats/history`, {
            method: 'GET',
            headers: getHeaders()
        });
        if (!res.ok) return { history: [], usage_count: 0 };
        return await res.json(); // { history: [{id, role, text}], usage_count }
    },

    clearDashboardChat: async () => {
        const res = await fetch(`${API_URL}/chat/dashboard`, {
            method: 'DELETE',
            headers: getHeaders()
        });

        if (!res.ok) throw new Error('Error al limpiar el chat');
        return await res.json();
    },

    sendEmail: async (candidateId, candidateEmail, newStatus, templateType) => {
        const res = await fetch(`${API_URL}/email/send-candidate`, {
            method: 'POST',
            headers: { ...getHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({
                candidate_id: candidateId,
                email: candidateEmail,
                status: newStatus,
                template_type: templateType
            })
        });

        return parseOrThrow(res, 'Error enviando email');
    },

    // Comparación en el backend, con caché por análisis vigente
    compareCandidates: async (candidateIdA, candidateIdB) => {
        const res = await fetch(`${API_URL}/analyze/compare`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({
                candidate_id_a: candidateIdA,
                candidate_id_b: candidateIdB
            })
        });

        // { winner, reason, advantage_a, advantage_b, verdict, comparison_id, cached }
        return parseOrThrow(res, 'Error al comparar candidatos');
    },

    seedData: async () => {
        const res = await fetch(`${API_URL}/seed`, {
            method: 'POST',
            headers: getHeaders()
        });
        if (!res.ok) throw new Error('Error generando datos');
        return res.json();
    },
};
