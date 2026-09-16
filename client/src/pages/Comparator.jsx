/* eslint-disable react-doctor/no-giant-component, react-doctor/prefer-useReducer, react-doctor/no-multi-comp, react-doctor/prefer-module-scope-static-value, react-doctor/no-initialize-state, react-doctor/control-has-associated-label, react-doctor/no-fetch-in-effect */
import React, { useState, useEffect } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';

// --- IMPORTS API ---
import { candidatesAPI } from '../api/candidates';
import { featuresAPI } from '../api/features';

// --- IMPORTS COMPONENTES ---
import ComparatorHeader from '../components/comparator/ComparatorHeader';
import CandidateSelector from '../components/comparator/CandidateSelector';
import ResultCard from '../components/comparator/ResultCard';
import VerdictCard from '../components/comparator/VerdictCard';

const Comparator = () => {
    const [candidates, setCandidates] = useState([]);
    const [selectedA, setSelectedA] = useState("");
    const [selectedB, setSelectedB] = useState("");
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);

    // Cargar candidatos al inicio usando la API centralizada
    // eslint-disable-next-line react-doctor/no-initialize-state
    useEffect(() => {
        const fetchCandidates = async () => {
            try {
                const data = await candidatesAPI.getAll();
                if (Array.isArray(data)) {
                    setCandidates(data);
                }
            } catch (error) {
                console.error("Error fetching candidates for comparator:", error);
            }
        };
        fetchCandidates();
    }, []);

    const handleCompare = async () => {
        if (!selectedA || !selectedB) return toast.error("Selecciona dos candidatos");
        if (selectedA === selectedB) return toast.error("Elige candidatos distintos");

        setLoading(true);
        setResult(null);

        try {
            // La comparación corre en el backend, que verifica los candidatos, consume la
            // cuota y cachea el resultado por análisis vigente (ADR-05, Flujo_Versus_AI)
            const data = await featuresAPI.compareCandidates(selectedA, selectedB);
            setResult(data);
            toast.success(data.cached ? "Análisis recuperado de la caché" : "¡Análisis completado!");
        } catch (error) {
            console.error(error);
            if (error.status === 403) {
                // "Función exclusiva Premium." — el comparador está deshabilitado en starter
                toast.error(error.message);
            } else if (error.status === 409) {
                toast.error("Ambos candidatos necesitan un análisis antes de compararse.");
            } else if (error.status === 404) {
                toast.error("Uno de los candidatos ya no existe.");
            } else {
                toast.error("Error al comparar. Verifica tu conexión.");
            }
        } finally {
            setLoading(false);
        }
    };

    // Helper visual
    const getCandidateName = (id) => candidates.find(c => c.id === id)?.name || "Candidato";

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 md:p-12 transition-colors">
            <div className="max-w-6xl mx-auto">

                <ComparatorHeader />

                <CandidateSelector
                    candidates={candidates}
                    selectedA={selectedA}
                    setSelectedA={setSelectedA}
                    selectedB={selectedB}
                    setSelectedB={setSelectedB}
                    onCompare={handleCompare}
                    loading={loading}
                />

                {/* RESULTADOS */}
                <AnimatePresence>
                    {result && (
                        <m.div
                            initial={{ opacity: 0, y: 40 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="grid md:grid-cols-2 gap-8"
                        >
                            {/* CARD GANADOR A */}
                            <ResultCard
                                isWinner={result.winner === "A"}
                                name={getCandidateName(selectedA)}
                                points={result.advantage_a}
                            />

                            {/* CARD GANADOR B */}
                            <ResultCard
                                isWinner={result.winner === "B"}
                                name={getCandidateName(selectedB)}
                                points={result.advantage_b}
                            />

                            {/* VEREDICTO FINAL */}
                            <VerdictCard
                                verdict={result.verdict}
                                winnerName={result.winner === "A" ? getCandidateName(selectedA) : getCandidateName(selectedB)}
                            />
                        </m.div>
                    )}
                </AnimatePresence>

            </div>
        </div>
    );
};

export default Comparator;