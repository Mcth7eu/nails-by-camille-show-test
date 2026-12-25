
document.addEventListener("DOMContentLoaded", async () => {

    // =====================================
    // SUPABASE
    // =====================================

    const db = window.supabaseClient;

    if (!db) {
        console.error("Supabase n'est pas chargé.");
        return;
    }

    // =====================================
    // GALERIE — AGRANDISSEMENT DES PHOTOS
    // =====================================

    const photos = document.querySelectorAll(".gallery-photo");
    const lightbox = document.getElementById("lightbox");

    if (lightbox && photos.length > 0) {

        const image = document.getElementById("lightboxImage");
        const counter = document.getElementById("lightboxCounter");
        const close = document.getElementById("lightboxClose");
        const previous = document.getElementById("lightboxPrevious");
        const next = document.getElementById("lightboxNext");

        const images = Array.from(photos).map(photo =>
            photo.querySelector("img")?.src
        ).filter(Boolean);

        let index = 0;

        function showPhoto(i) {
            index = (i + images.length) % images.length;

            image.src = images[index];
            counter.textContent = `${index + 1} / ${images.length}`;
        }

        function openLightbox(i) {
            showPhoto(i);
            lightbox.classList.add("open");
            lightbox.setAttribute("aria-hidden", "false");
            document.body.style.overflow = "hidden";
        }

        function closeLightbox() {
            lightbox.classList.remove("open");
            lightbox.setAttribute("aria-hidden", "true");
            document.body.style.overflow = "";
        }

        photos.forEach((photo, i) => {
            photo.addEventListener("click", () => openLightbox(i));
        });

        close?.addEventListener("click", closeLightbox);

        previous?.addEventListener("click", () => {
            showPhoto(index - 1);
        });

        next?.addEventListener("click", () => {
            showPhoto(index + 1);
        });

        lightbox.addEventListener("click", event => {
            if (event.target === lightbox) {
                closeLightbox();
            }
        });

        document.addEventListener("keydown", event => {

            if (!lightbox.classList.contains("open")) return;

            if (event.key === "Escape") {
                closeLightbox();
            }

            if (event.key === "ArrowLeft") {
                showPhoto(index - 1);
            }

            if (event.key === "ArrowRight") {
                showPhoto(index + 1);
            }
        });
    }

   
    // =====================================
    // COMPTE ET NAVIGATION SUR TOUTES LES PAGES
    // =====================================

    let globalUser = null;
    let globalProfile = null;

    const header = document.querySelector(".header");
    const navigation = header?.querySelector(".navigation");
    const globalAccountLink =
        header?.querySelector('a[href="connexion.html"]');

    // Indicateur de connexion indépendant du menu
    const connectionBadge = document.createElement("div");
    connectionBadge.id = "globalConnectionBadge";
    connectionBadge.textContent = "● Connecté";
    connectionBadge.hidden = true;
    document.body.appendChild(connectionBadge);

    // Liens de navigation
    const appointmentsLink = document.getElementById("appointmentsLink");
    let dashboardLink = null;

    if (navigation) {


        dashboardLink = document.createElement("a");
        dashboardLink.href = "dashboard.html";
        dashboardLink.textContent = "Dashboard";
        dashboardLink.hidden = true;
        navigation.appendChild(dashboardLink);
    }

    // Déconnexion accessible depuis l'indicateur
    connectionBadge.style.cursor = "pointer";
    connectionBadge.title = "Cliquer pour se déconnecter";

    connectionBadge.addEventListener("click", async () => {

        const confirmation = confirm("Voulez-vous vous déconnecter ?");

        if (!confirmation) return;

        const { error } = await db.auth.signOut();

        if (error) {
            console.error(error);
            alert("Impossible de se déconnecter.");
            return;
        }

        window.location.href = "index.html";
    });

    async function updateGlobalAccount() {

        const { data, error } = await db.auth.getUser();

        if (error) {
            console.error("Erreur utilisateur :", error.message);
            globalUser = null;
            globalProfile = null;
        } else {
            globalUser = data.user || null;
            globalProfile = null;
        }

        if (globalUser) {

            const { data: profile, error: profileError } = await db
                .from("profiles")
                .select("full_name, role")
                .eq("id", globalUser.id)
                .single();

            if (profileError) {
                console.error("Erreur profil :", profileError.message);
            } else {
                globalProfile = profile;
            }
        }

        if (!globalUser) {

            connectionBadge.hidden = true;

            if (globalAccountLink) {
                globalAccountLink.textContent = "Mon compte";
                globalAccountLink.href = "connexion.html";
                globalAccountLink.hidden = false;
            }

            if (appointmentsLink) appointmentsLink.hidden = true;
            if (dashboardLink) dashboardLink.hidden = true;

            return;
        }

        connectionBadge.textContent = "● Connecté";
        connectionBadge.hidden = false;

        if (globalAccountLink) {
            globalAccountLink.hidden = true;
        }

        const role = String(
            globalProfile?.role || ""
        ).toLowerCase();

        const isStaff = ["admin", "manager"].includes(role);

        if (appointmentsLink) {
            appointmentsLink.hidden = isStaff;
        }

        if (dashboardLink) {
            dashboardLink.hidden = !isStaff;
        }
    }

    await updateGlobalAccount();

    db.auth.onAuthStateChange(() => {
        setTimeout(updateGlobalAccount, 0);
    });

    // =====================================
    // FIN DE LA GESTION GLOBALE
    // =====================================

    // =====================================
    // ÉLÉMENTS DE RÉSERVATION
    // =====================================

    const serviceSelect = document.getElementById("service");
    const calendar = document.getElementById("calendar");

    // Les fonctionnalités de réservation ne démarrent
    // que sur la page reserver.html.
    if (!serviceSelect || !calendar) return;

    const calendarTitle = document.getElementById("calendarTitle");
    const previousWeek = document.getElementById("previousWeek");
    const nextWeek = document.getElementById("nextWeek");
    const selectedSlotText = document.getElementById("selectedSlot");
    const form = document.getElementById("reservationForm");
    const submitButton = form.querySelector('[type="submit"]');

    const connectionIndicator =
        document.getElementById("connectionIndicator");

    const bookingConfirmation =
        document.getElementById("bookingConfirmation");

    const confirmationDetails =
        document.getElementById("confirmationDetails");

    const demoNotice = form.querySelector(".demo-notice");

    let services = [];
    let reservations = [];
    let currentUser = null;

    let selectedDate = null;
    let selectedTime = null;

    let availabilityLoaded = false;
    let sendingReservation = false;

    // =====================================
    // MESSAGES
    // =====================================

    const status = document.createElement("p");
    status.className = "reservation-status";
    status.setAttribute("role", "status");
    form.appendChild(status);

    // Les coordonnées viennent du compte client.
    form.querySelector(".form-row")?.setAttribute("hidden", "");

    document.getElementById("email")
        ?.parentElement?.setAttribute("hidden", "");

    // Ces champs ne sont plus obligatoires.
    document.getElementById("firstName")?.removeAttribute("required");
    document.getElementById("lastName")?.removeAttribute("required");
    document.getElementById("email")?.removeAttribute("required");

    if (demoNotice) {
        demoNotice.textContent =
            "Connectez-vous à votre compte pour réserver.";
    }

    // =====================================
    // CONNEXION À LA RÉSERVATION
    // =====================================

    function updateConnectionDisplay() {

        if (!currentUser) {

            connectionIndicator.textContent = "● Non connecté";
            connectionIndicator.className =
                "connection-indicator disconnected";

            submitButton.disabled = true;

            if (demoNotice) {
                demoNotice.textContent =
                    "Connectez-vous à votre compte pour réserver.";
            }

            return;
        }

        connectionIndicator.textContent =
            "● Connecté : " + currentUser.email;

        connectionIndicator.className =
            "connection-indicator connected";

        submitButton.disabled = false;

        if (demoNotice) {
            demoNotice.textContent =
                "Vous êtes connecté. Vous pouvez réserver votre rendez-vous.";
        }
    }

    async function checkUser() {

        const { data, error } = await db.auth.getUser();

        if (error) {
            console.error("Erreur de connexion :", error.message);
            currentUser = null;
        } else {
            currentUser = data.user || null;
        }

        updateConnectionDisplay();
    }

    await checkUser();

    db.auth.onAuthStateChange((event, session) => {
        currentUser = session?.user || null;
        updateConnectionDisplay();
    });

    // =====================================
    // CHARGEMENT DES PRESTATIONS
    // =====================================

    async function loadServices() {

        const { data, error } = await db
            .from("services")
            .select("id, name, price, duration")
            .eq("active", true)
            .order("sort_order");

        if (error) {
            console.error("Erreur prestations :", error.message);
            status.textContent =
                "Impossible de charger les prestations.";
            return false;
        }

        services = data || [];

        serviceSelect.innerHTML =
            '<option value="">Choisir une prestation</option>';

        services.forEach(service => {
            const option = document.createElement("option");

            option.value = service.id;
            option.textContent =
                `${service.name} — ${Number(service.price).toFixed(2)} €`;

            serviceSelect.appendChild(option);
        });

        return true;
    }

    function getSelectedService() {
        return services.find(
            service => service.id === serviceSelect.value
        );
    }

    // =====================================
    // DATES
    // =====================================

    function mondayOf(date) {
        const result = new Date(date);
        const day = result.getDay();

        result.setDate(
            result.getDate() + (day === 0 ? -6 : 1 - day)
        );

        result.setHours(0, 0, 0, 0);

        return result;
    }

    function addDays(date, amount) {
        const result = new Date(date);
        result.setDate(result.getDate() + amount);
        return result;
    }

    function startOfDay(date) {
        const result = new Date(date);
        result.setHours(0, 0, 0, 0);
        return result;
    }

    let currentWeek = mondayOf(new Date());

    function dateKey(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function formatDate(date) {
        return date.toLocaleDateString("fr-FR", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
    }

    function sameDate(a, b) {
        return a && b && a.toDateString() === b.toDateString();
    }

    // =====================================
    // HORAIRES
    // =====================================

    const openingTimes = [
        "09:00", "09:30",
        "10:00", "10:30",
        "11:00", "11:30",
        "12:30", "13:00",
        "13:30", "14:00",
        "14:30", "15:00",
        "15:30", "16:00",
        "16:30"
    ];

    function timeToMinutes(time) {
        const [hours, minutes] = time.split(":").map(Number);
        return hours * 60 + minutes;
    }

    function isValidTime(start, duration) {

        const end = new Date(start.getTime() + duration * 60000);

        const morningClosing = new Date(start);
        morningClosing.setHours(12, 0, 0, 0);

        const afternoonOpening = new Date(start);
        afternoonOpening.setHours(12, 30, 0, 0);

        const afternoonClosing = new Date(start);
        afternoonClosing.setHours(17, 0, 0, 0);

        const morningSlot =
            start.getHours() < 12 && end <= morningClosing;

        const afternoonSlot =
            start >= afternoonOpening && end <= afternoonClosing;

        return morningSlot || afternoonSlot;
    }

    // =====================================
    // DISPONIBILITÉS
    // =====================================

    async function refreshReservations() {

        availabilityLoaded = false;
        renderCalendar();

        const endOfWeek = addDays(currentWeek, 5);

        const maximumDate = new Date();
        maximumDate.setDate(maximumDate.getDate() + 30);

        const endDate =
            endOfWeek > maximumDate ? maximumDate : endOfWeek;

        const { data, error } = await db.rpc(
            "get_public_availability",
            {
                p_start_date: dateKey(currentWeek),
                p_end_date: dateKey(endDate)
            }
        );

        if (error) {
            console.error("Erreur disponibilités :", error.message);
            status.textContent =
                "Impossible de charger les disponibilités.";

            availabilityLoaded = false;
            renderCalendar();
            return;
        }

        reservations = (data || []).map(item => ({
            date: item.appointment_date,
            heure: String(item.start_time).slice(0, 5),
            duree: Number(item.duration_minutes)
        }));

        availabilityLoaded = true;
        renderCalendar();
    }

    function isAlreadyBooked(date, time, duration) {

        const startA = timeToMinutes(time);
        const endA = startA + duration;
        const key = dateKey(date);

        return reservations.some(reservation => {

            if (reservation.date !== key) return false;

            const startB = timeToMinutes(reservation.heure);
            const endB = startB + reservation.duree;

            return startA < endB && startB < endA;
        });
    }

    // =====================================
    // AFFICHAGE CALENDRIER
    // =====================================

    function renderCalendar() {

        calendar.innerHTML = "";

        const now = new Date();
        const today = startOfDay(now);

        const maximumDate = new Date();
        maximumDate.setDate(maximumDate.getDate() + 30);
        maximumDate.setHours(23, 59, 59, 999);

        const service = getSelectedService();
        const lastDay = addDays(currentWeek, 5);

        calendarTitle.textContent =
            `${currentWeek.toLocaleDateString("fr-FR", {
                day: "numeric",
                month: "long"
            })} – ${lastDay.toLocaleDateString("fr-FR", {
                day: "numeric",
                month: "long"
            })}`;

        for (let i = 0; i < 6; i++) {

            const date = addDays(currentWeek, i);

            const dayColumn = document.createElement("div");
            dayColumn.className = "calendar-day";

            const heading = document.createElement("div");
            heading.className = "calendar-day-header";

            heading.innerHTML = `
                <span>${date.toLocaleDateString("fr-FR", {
                    weekday: "short"
                })}</span>
                <strong>${date.getDate()}</strong>
            `;

            dayColumn.appendChild(heading);

            const slots = document.createElement("div");
            slots.className = "calendar-slots";

            if (date < today || date > maximumDate) {

                slots.textContent = "Indisponible";
                slots.classList.add("unavailable-day");

            } else if (!service) {

                slots.textContent = "Choisir un soin";
                slots.classList.add("empty-day");

            } else if (!availabilityLoaded) {

                slots.textContent = "Chargement...";
                slots.classList.add("empty-day");

            } else {

                openingTimes.forEach(time => {

                    const button = document.createElement("button");
                    button.type = "button";
                    button.className = "calendar-slot";
                    button.textContent = time;

                    const [hour, minute] = time.split(":").map(Number);

                    const start = new Date(date);
                    start.setHours(hour, minute, 0, 0);

                    const unavailable =
                        start <= now ||
                        !isValidTime(start, Number(service.duration)) ||
                        isAlreadyBooked(date, time, Number(service.duration));

                    if (unavailable) {

                        button.classList.add("unavailable");
                        button.disabled = true;

                    } else {

                        if (
                            sameDate(selectedDate, date) &&
                            selectedTime === time
                        ) {
                            button.classList.add("selected");
                        }

                        button.addEventListener("click", () => {

                            selectedDate = new Date(date);
                            selectedTime = time;

                            selectedSlotText.textContent =
                                `Votre choix : ${formatDate(date)} à ${time}`;

                            renderCalendar();
                        });
                    }

                    slots.appendChild(button);
                });
            }

            dayColumn.appendChild(slots);
            calendar.appendChild(dayColumn);
        }

        previousWeek.disabled =
            currentWeek <= mondayOf(new Date());

        nextWeek.disabled =
            addDays(currentWeek, 7) > maximumDate;
    }

    // =====================================
    // NAVIGATION
    // =====================================

    previousWeek.addEventListener("click", async () => {

        if (previousWeek.disabled) return;

        currentWeek = addDays(currentWeek, -7);
        await refreshReservations();
    });

    nextWeek.addEventListener("click", async () => {

        if (nextWeek.disabled) return;

        currentWeek = addDays(currentWeek, 7);
        await refreshReservations();
    });

    // =====================================
    // CHANGEMENT PRESTATION
    // =====================================

    serviceSelect.addEventListener("change", () => {

        selectedDate = null;
        selectedTime = null;

        const service = getSelectedService();

        if (service) {
            selectedSlotText.textContent =
                `${Number(service.price).toFixed(2)} € · Durée : ${service.duration / 60} h`;
        } else {
            selectedSlotText.textContent =
                "Aucun créneau sélectionné.";
        }

        renderCalendar();
    });

    // =====================================
    // RÉSERVATION
    // =====================================

    form.addEventListener("submit", async event => {

        event.preventDefault();

        if (sendingReservation) return;

        await checkUser();

        if (!currentUser) {
            status.textContent =
                "Connectez-vous à votre compte avant de réserver.";
            return;
        }

        const service = getSelectedService();

        if (!service) {
            alert("Choisissez une prestation.");
            return;
        }

        if (!selectedDate || !selectedTime) {
            alert("Choisissez un créneau.");
            return;
        }

        if (!availabilityLoaded) {
            alert("Les disponibilités ne sont pas encore chargées.");
            return;
        }

        sendingReservation = true;
        submitButton.disabled = true;
        submitButton.textContent = "Enregistrement...";

        status.textContent = "";
        status.classList.remove("success");

        try {

            const { data: authData, error: authError } =
                await db.auth.getUser();

            if (authError || !authData.user) {
                throw new Error("Votre connexion a expiré. Reconnectez-vous.");
            }

            const appointmentDate = new Date(selectedDate);
            const appointmentTime = selectedTime;

            const { data, error } = await db.rpc(
                "create_reservation",
                {
                    p_service_id: service.id,
                    p_appointment_date: dateKey(appointmentDate),
                    p_start_time: appointmentTime,
                    p_notes: document.getElementById("notes").value.trim()
                }
            );

            if (error) {
                throw new Error(error.message);
            }

            if (!data) {
                throw new Error("La réservation n'a pas été confirmée par le serveur.");
            }

            // Confirmation uniquement après succès Supabase.
            bookingConfirmation.hidden = false;

            confirmationDetails.innerHTML = `
                <strong>${service.name}</strong><br>
                ${formatDate(appointmentDate)} à ${appointmentTime}<br>
                Prix : ${Number(service.price).toFixed(2)} €<br>
                <strong>Statut : Confirmé</strong>
            `;

            status.textContent =
                "Votre rendez-vous a bien été enregistré dans notre système.";

            status.classList.add("success");

            form.reset();

            selectedDate = null;
            selectedTime = null;

            selectedSlotText.textContent =
                "Aucun créneau sélectionné.";

            serviceSelect.value = "";

            await refreshReservations();

            bookingConfirmation.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });

        } catch (error) {

            console.error("Erreur de réservation :", error);

            status.textContent =
                error.message || "Une erreur est survenue.";

            status.classList.remove("success");

            await refreshReservations();

        } finally {

            sendingReservation = false;
            submitButton.textContent = "Confirmer mon rendez-vous";

            submitButton.disabled = !currentUser;
        }
    });

    // =====================================
    // DÉMARRAGE
    // =====================================

    const servicesLoaded = await loadServices();

    if (servicesLoaded) {
        await refreshReservations();
    }

});
