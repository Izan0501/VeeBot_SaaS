import React, { useState } from 'react';
import { m } from 'framer-motion';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';

// --- IMPORTS API Y COMPONENTES ---
import { candidatesAPI } from '../api/candidates';
import ImportHeader from '../components/import/ImportHeader';
import DragDropZone from '../components/import/DragDropZone';
import FileList from '../components/import/FileList';
import UploadStatus from '../components/import/UploadStatus';

const ImportData = () => {
    const navigate = useNavigate();
    const [dragActive, setDragActive] = useState(false);
    const [files, setFiles] = useState([]);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const statusMsg = React.useRef('');

    // --- MANEJO DE ARCHIVOS ---
    const handleDrag = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === 'dragenter' || e.type === 'dragover') {
            setDragActive(true);
        } else if (e.type === 'dragleave') {
            setDragActive(false);
        }
    };

    const addFiles = (newFiles) => {
        const pdfFiles = Array.from(newFiles).filter(f => f.type === 'application/pdf');
        if (pdfFiles.length !== newFiles.length) toast.error('Solo se permiten archivos PDF');
        setFiles(prev => [...prev, ...pdfFiles]);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
    };

    const handleChange = (e) => {
        e.preventDefault();
        if (e.target.files?.length) addFiles(e.target.files);
    };

    const removeFile = (idx) => {
        setFiles(prev => prev.filter((_, i) => i !== idx));
    };

    // ─── FLUJO DE UPLOAD ───────────────────────────────────────────────────────
    // 1. El backend sube el PDF a Storage, extrae el texto y encola el scoring
    // 2. El worker `ai_scoring` analiza con Gemini (ADR-05: la IA nunca corre acá)
    // 3. Esta pantalla refresca la lista hasta que cada candidato tenga `analyzed_at`
    //
    // Se espera por `analyzed_at` y NO por `score > 0`: un score de 0 es un
    // resultado válido (un CV muy flojo lo recibe), y esperarlo colgaría la UI.
    // ───────────────────────────────────────────────────────────────────────────
    const handleUpload = async () => {
        if (files.length === 0) return;

        setIsUploading(true);
        setUploadProgress(5);
        statusMsg.current = 'Subiendo archivos…';

        const formData = new FormData();
        files.forEach(f => formData.append('files', f));

        try {
            const uploadRes = await candidatesAPI.upload(formData);
            const uploaded = uploadRes.candidates ?? [];
            const failed = uploadRes.errors ?? [];

            if (uploaded.length === 0) {
                throw new Error('No se pudieron procesar los archivos.');
            }

            failed.forEach(f => toast.error(`${f.file}: ${f.msg}`));
            const duplicates = uploaded.filter(c => c.duplicate).length;
            if (duplicates > 0) {
                toast(`${duplicates} CV(s) ya estaban cargados: se reutilizan.`);
            }

            setUploadProgress(20);
            statusMsg.current = `Analizando ${uploaded.length} CVs con IA…`;

            // ── Espera del scoring en segundo plano ───────────────────────────
            const ids = new Set(uploaded.map(c => c.id));
            const POLL_MS = 3000;
            const deadline = Date.now() + 180000; // 3 min: scoring + reintentos del worker
            let analyzed = 0;

            while (Date.now() < deadline) {
                const all = await candidatesAPI.getAll();
                const mine = all.filter(c => ids.has(c.id));
                analyzed = mine.filter(c => c.analyzed_at).length;

                setUploadProgress(20 + Math.round((analyzed / ids.size) * 80));
                statusMsg.current = `Analizados ${analyzed}/${ids.size} CVs…`;

                if (analyzed === ids.size) break;
                await new Promise(resolve => setTimeout(resolve, POLL_MS));
            }

            if (analyzed < ids.size) {
                toast(`${ids.size - analyzed} CV(s) siguen analizándose: aparecerán en el dashboard.`);
            }

            setUploadProgress(100);
            statusMsg.current = '¡Completado!';

            setTimeout(() => {
                toast.custom((t) => (
                    <div className={`${t.visible ? 'animate-toast-enter' : 'animate-toast-leave'} max-w-sm w-full bg-neutral-900/95 backdrop-blur-md border border-neutral-800 shadow-2xl rounded-xl pointer-events-auto flex items-center p-4 gap-3 relative`}>
                        <div className="flex shrink-0 items-center justify-center w-8 h-8 rounded-full bg-green-500/10 text-green-400">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                        </div>
                        <div className="flex-1 text-sm font-medium text-white">
                            {`✅ ${uploaded.length} CVs procesados correctamente.`}
                        </div>
                        <button
                            type="button"
                            onClick={() => toast.dismiss(t.id)}
                            className="text-neutral-400 hover:text-white transition-colors p-1.5 rounded-md hover:bg-neutral-800"
                            aria-label="Close"
                        >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                    </div>
                ), { duration: 2000 });
                setFiles([]);
                setIsUploading(false);
                setUploadProgress(0);
                statusMsg.current = '';
                navigate('/dashboard');
            }, 800);

        } catch (error) {
            console.error(error);
            toast.error(error.message || 'Error al subir archivos');
            setIsUploading(false);
            setUploadProgress(0);
            statusMsg.current = '';
        }
    };

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 md:p-12 transition-colors duration-300">
            <div className="max-w-5xl mx-auto">

                <ImportHeader />

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

                    <DragDropZone
                        dragActive={dragActive}
                        onDrag={handleDrag}
                        onDrop={handleDrop}
                        onFileSelect={handleChange}
                    />

                    {/* --- PANEL LATERAL --- */}
                    <m.div
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.3 }}
                        className="flex flex-col h-[500px]"
                    >
                        <div className="flex-1 bg-white dark:bg-slate-900 rounded-[30px] border border-slate-200 dark:border-slate-800 shadow-xl p-6 flex flex-col overflow-hidden">
                            <h3 className="font-bold text-slate-900 dark:text-white mb-4 flex items-center justify-between">
                                <span>Cola de Procesamiento</span>
                                <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-1 rounded-lg text-xs">
                                    {files.length} Archivos
                                </span>
                            </h3>

                            <FileList
                                files={files}
                                onRemove={removeFile}
                                isUploading={isUploading}
                            />

                            <UploadStatus
                                isUploading={isUploading}
                                progress={uploadProgress}
                                hasFiles={files.length > 0}
                                onUpload={handleUpload}
                            />
                        </div>
                    </m.div>
                </div>
            </div>
        </div>
    );
};

export default ImportData;