import { StyleSheet, Text, View, Alert, Pressable, TextInput, ActivityIndicator } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import MapView, { type Region } from 'react-native-maps';
import { useEffect, useState, useRef } from 'react';
import * as Location from 'expo-location';
import { Marker, Callout } from 'react-native-maps';
import * as Clipboard from 'expo-clipboard';
import hospedajes from './data/hospedajes.bagua.json';

const BAGUA: Region = {
  latitude: -5.639,
  longitude: -78.532,
  latitudeDelta: 0.025,
  longitudeDelta: 0.025,
};

type Punto = { latitude: number; longitude: number };

type Hospedaje = {
  id: string;
  nombre: string;
  direccion: string;
  descripcion: string;
  latitud: number;
  longitud: number;
};

export default function App() {
  const [posicion, setPosicion] = useState<Punto | null>(null);
  const [estado, setEstado] = useState('Esperando permiso de ubicación');
  const mapaRef = useRef<MapView>(null);
  const seguirRef = useRef(true);
  const [consulta, setConsulta] = useState('');
  const [buscando, setBuscando] = useState(false);

  function centrarEn(punto: Punto) {
    mapaRef.current?.animateToRegion(
      { ...punto, latitudeDelta: 0.01, longitudeDelta: 0.01 },
      450
    );
  }

  useEffect(() => {
    let activo = true;
    let suscripcion: Location.LocationSubscription | undefined;

    async function iniciarSeguimiento() {
      try {
        const permiso = await Location.requestForegroundPermissionsAsync();

        if (!permiso.granted) {
          if (activo) setEstado('Permiso denegado: sin seguimiento');
          return;
        }

        const primera = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });

        if (!activo) return;
        const puntoInicial = {
          latitude: primera.coords.latitude,
          longitude: primera.coords.longitude,
        };

        setPosicion(puntoInicial);
        centrarEn(puntoInicial);
        setEstado('Seguimiento activo en primer plano');

        suscripcion = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            distanceInterval: 5,
            timeInterval: 2000,
          },
          (lectura) => {
            if (!activo) return;
            const nuevoPunto = {
              latitude: lectura.coords.latitude,
              longitude: lectura.coords.longitude,
            };
            setPosicion(nuevoPunto);
            if (seguirRef.current) centrarEn(nuevoPunto);
          },
          (razon) => {
            if (activo) setEstado('Error de ubicación: ' + razon);
          }
        );
        if (!activo) suscripcion.remove();
      } catch {
        if (activo) setEstado('No se pudo iniciar el seguimiento');
      }
    }
    void iniciarSeguimiento();
    return () => {
      activo = false;
      suscripcion?.remove();
    };
  }, []);

  async function copiarCoordenadas() {
    if (!posicion) {
      Alert.alert('Sin ubicación', 'Espera la primera lectura del teléfono.');
      return;
    }
    const texto = posicion.latitude.toFixed(6) + ', ' +
      posicion.longitude.toFixed(6);
    await Clipboard.setStringAsync(texto);
    Alert.alert('Copiado', texto);
  }

  async function buscarLugar() {
    const entrada = consulta.trim();

    if (!entrada) {
      Alert.alert('Búsqueda vacía', 'Escribe una dirección o latitud, longitud.');
      return;
    }

    setBuscando(true);

    try {
      let destino: Punto;
      const par = entrada.match(
        /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/
      );
      if (par) {
        destino = { latitude: Number(par[1]), longitude: Number(par[2]) };
        if (Math.abs(destino.latitude) > 90 ||
          Math.abs(destino.longitude) > 180) {
          throw new Error('Coordenadas fuera de rango.');
        }
      } else {
        const resultados = await Location.geocodeAsync(
          entrada + ', Bagua, Amazonas, Perú'
        );
        if (resultados.length === 0) {
          throw new Error('No se encontró esa dirección.');
        }
        destino = {
          latitude: resultados[0].latitude,
          longitude: resultados[0].longitude,
        };
      }
      seguirRef.current = false;
      centrarEn(destino);
      setEstado('Viendo resultado; el GPS sigue activo');
    } catch (error) {
      Alert.alert(
        'Búsqueda fallida',
        error instanceof Error ? error.message : 'Revisa el texto y la conexión.'
      );
    } finally {
      setBuscando(false);
    }
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <Text style={styles.title}>Explorar Bagua</Text>

        <Text style={styles.status}>{estado}</Text>

        <TextInput
          style={styles.input}
          value={consulta}
          onChangeText={setConsulta}
          placeholder="Ej.: Av. Héroes del Cenepa o -5.639, -78.532"
          autoCapitalize="none"
        />

        <Pressable style={styles.button} onPress={() => void buscarLugar()}>
          <Text style={styles.buttonText}>Buscar en el mapa</Text>
        </Pressable>
        {buscando && <ActivityIndicator />}

        <Text style={styles.coordinates}>
          {posicion
            ? 'Lat: ' + posicion.latitude.toFixed(6) +
            ' · Lon: ' + posicion.longitude.toFixed(6)
            : 'Coordenadas pendientes'}
        </Text>

        <Pressable style={styles.button} onPress={() => void copiarCoordenadas()}>
          <Text style={styles.buttonText}>Copiar coordenadas</Text>
        </Pressable>

        <Pressable
          style={styles.button}
          onPress={() => {
            if (!posicion) return;
            seguirRef.current = true;
            centrarEn(posicion);
            setEstado('Seguimiento activo en primer plano');
          }}
        >
          <Text style={styles.buttonText}>Seguir mi ubicación</Text>
        </Pressable>

        <View style={styles.mapArea}>
          <MapView style={styles.map} initialRegion={BAGUA} ref={mapaRef}>
            {posicion && (
              <Marker
                coordinate={posicion}
                title="Mi ubicación"
                pinColor="#2563eb"
              />
            )}
            {(hospedajes as Hospedaje[]).map((hospedaje) => (
              <Marker
                key={hospedaje.id}
                coordinate={{
                  latitude: hospedaje.latitud,
                  longitude: hospedaje.longitud,
                }}
                pinColor="#f97316"
              >
                <Callout>
                  <View style={styles.callout}>
                    <Text style={styles.calloutTitle}>{hospedaje.nombre}</Text>
                    <Text>{hospedaje.direccion}</Text>
                    <Text>{hospedaje.descripcion}</Text>
                  </View>
                </Callout>
              </Marker>
            ))}
          </MapView>

        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  title: { fontSize: 22, fontWeight: '700', padding: 12 },
  status: { paddingHorizontal: 12, paddingBottom: 8, color: '#334155' },
  mapArea: { flex: 1 },
  map: { flex: 1 },
  coordinates: { paddingHorizontal: 12, marginBottom: 8 },
  button: {
    marginHorizontal: 12, marginBottom: 8, padding: 10,
    backgroundColor: '#1d4ed8', borderRadius: 8, alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '700' },
  input: {
    marginHorizontal: 12, marginBottom: 8, padding: 10,
    borderWidth: 1, borderColor: '#94a3b8', borderRadius: 8,
    backgroundColor: 'white',
  },
  callout: { width: 220, padding: 10 },
  calloutTitle: { fontWeight: '700', fontSize: 15, marginBottom: 5 }
});