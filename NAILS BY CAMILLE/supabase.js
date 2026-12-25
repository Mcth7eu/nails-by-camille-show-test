
// =========================================
// NAILS BY CAMILLE — CONNEXION SUPABASE
// =========================================

const SUPABASE_URL = "https://sdrhorocfwacithnrgcy.supabase.co";

const SUPABASE_ANON_KEY = "sb_publishable_wSPjJ-i4WNhLVyv8DgGb2w_1e-SYUNm";

// Initialisation de Supabase
window.supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
);

// Vérifier si un utilisateur est connecté
async function getCurrentUser() {
    const { data, error } = await supabaseClient.auth.getUser();

    if (error) {
        console.error("Erreur utilisateur :", error.message);
        return null;
    }

    return data.user;
}

// Récupérer le profil et le rôle
async function getCurrentProfile() {
    const user = await getCurrentUser();

    if (!user) return null;

    const { data, error } = await supabaseClient
        .from("profiles")
        .select("full_name, role")
        .eq("id", user.id)
        .single();

    if (error) {
        console.error("Erreur profil :", error.message);
        return null;
    }

    return data;
}

// Déconnexion
async function logout() {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        console.error("Erreur déconnexion :", error.message);
        return false;
    }

    window.location.href = "index.html";
    return true;
}
